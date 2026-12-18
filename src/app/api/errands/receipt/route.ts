import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireRunner } from '@/lib/serverAuth';
import { SubmitReceiptSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import {
  ALLOWED_IMAGE_MIME,
  ensurePrivateImageBucket,
  extractImageExt,
  MAX_IMAGE_BYTES,
  RECEIPT_BUCKET,
  resolveSignedStorageUrl,
} from '@/lib/storageUrls';

/**
 * Allows the assigned runner to record the actual item purchase cost and
 * optional receipt/item proof photo (via multipart upload or legacy URL)
 * for a Two-Bucket Escrow errand.
 */
export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireRunner(req);
    if (authCheck.response) return authCheck.response;

    const runnerId = authCheck.auth.user.id;
    const ip = getClientIp(req);
    const rate = checkRateLimit(`errand-receipt:${runnerId || ip}`, 20, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const contentType = req.headers.get('content-type') || '';
    let errandId = '';
    let actualItemCost = 0;
    let receiptPhotoValue: string | null | undefined = undefined;
    let uploadedFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      errandId = String(formData.get('errandId') || '').trim();
      actualItemCost = Number(formData.get('actualItemCost'));
      const maybeFile = formData.get('receiptFile');
      const removeReceipt = String(formData.get('removeReceipt') || '') === 'true';

      if (maybeFile instanceof File && maybeFile.size > 0) {
        if (!ALLOWED_IMAGE_MIME.has(maybeFile.type.toLowerCase())) {
          return NextResponse.json(
            { success: false, error: 'Receipt photo must be a JPEG, PNG, or WebP image.' },
            { status: 400 },
          );
        }
        if (maybeFile.size > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { success: false, error: 'Receipt photo must be 5 MB or smaller.' },
            { status: 400 },
          );
        }
        uploadedFile = maybeFile;
      } else if (removeReceipt) {
        receiptPhotoValue = null;
      }

      const validation = SubmitReceiptSchema.safeParse({
        errandId,
        actualItemCost,
      });
      if (!validation.success) {
        return NextResponse.json(
          { success: false, error: 'Validation failed', details: validation.error.errors },
          { status: 400 },
        );
      }
      errandId = validation.data.errandId;
      actualItemCost = validation.data.actualItemCost;
    } else {
      const body = await req.json();
      const parseResult = SubmitReceiptSchema.safeParse(body);
      if (!parseResult.success) {
        return NextResponse.json(
          { success: false, error: 'Validation failed', details: parseResult.error.errors },
          { status: 400 },
        );
      }
      errandId = parseResult.data.errandId;
      actualItemCost = parseResult.data.actualItemCost;
      receiptPhotoValue = parseResult.data.receiptPhotoUrl || null;
    }

    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, runner_id, status, item_budget, receipt_photo_url')
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json(
        { success: false, error: 'Errand not found or you are not the assigned runner' },
        { status: 404 },
      );
    }

    if (!['assigned', 'in_progress', 'arrived'].includes(errand.status)) {
      return NextResponse.json(
        { success: false, error: `Cannot update receipt for errand in status: ${errand.status}` },
        { status: 400 },
      );
    }

    const itemBudget = Number(errand.item_budget || 0);
    if (itemBudget <= 0) {
      return NextResponse.json(
        { success: false, error: 'This errand does not have an escrowed item purchase budget' },
        { status: 400 },
      );
    }

    const roundedCost = Math.round(actualItemCost * 100) / 100;
    if (roundedCost > itemBudget) {
      return NextResponse.json(
        {
          success: false,
          error: `Actual item cost (₦${roundedCost.toLocaleString()}) cannot exceed the escrowed item budget (₦${itemBudget.toLocaleString()}).`,
        },
        { status: 400 },
      );
    }

    let finalReceiptPath: string | null =
      receiptPhotoValue !== undefined ? receiptPhotoValue : errand.receipt_photo_url || null;

    if (uploadedFile) {
      await ensurePrivateImageBucket(RECEIPT_BUCKET);
      const storagePath = `${errandId}/receipt-${Date.now()}.${extractImageExt(uploadedFile)}`;
      const buffer = Buffer.from(await uploadedFile.arrayBuffer());

      const { error: uploadErr } = await adminSupabase.storage
        .from(RECEIPT_BUCKET)
        .upload(storagePath, buffer, {
          contentType: uploadedFile.type || 'image/jpeg',
          upsert: true,
        });

      if (uploadErr) {
        console.warn('Receipt storage upload error:', uploadErr);
        return NextResponse.json(
          { success: false, error: 'Failed to store receipt photo. Please try again.' },
          { status: 500 },
        );
      }
      finalReceiptPath = storagePath;
    }

    const { data: updated, error: updateError } = await adminSupabase
      .from('errands')
      .update({
        actual_item_cost: roundedCost,
        receipt_photo_url: finalReceiptPath,
        updated_at: new Date().toISOString(),
      })
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .select('id, item_budget, actual_item_cost, receipt_photo_url')
      .single();

    if (updateError || !updated) {
      console.warn('Receipt update failed:', updateError);
      return NextResponse.json({ success: false, error: 'Failed to save receipt details' }, { status: 500 });
    }

    const receiptSignedUrl = await resolveSignedStorageUrl(
      RECEIPT_BUCKET,
      updated.receipt_photo_url,
      3600,
    );
    const expectedChangeRefund = Math.max(0, itemBudget - roundedCost);

    return NextResponse.json({
      success: true,
      errand: {
        ...updated,
        receipt_photo_url: receiptSignedUrl,
      },
      expectedChangeRefund,
    });
  } catch (error: any) {
    console.warn('Receipt submission exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
