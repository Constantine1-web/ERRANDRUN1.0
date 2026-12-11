import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/serverAuth';
import axios from 'axios';

export interface BankOption {
  name: string;
  code: string;
}

const FALLBACK_NIGERIAN_BANKS: BankOption[] = [
  { name: 'Access Bank', code: '044' },
  { name: 'Citibank Nigeria', code: '023' },
  { name: 'Ecobank Nigeria', code: '050' },
  { name: 'Fidelity Bank', code: '070' },
  { name: 'First Bank of Nigeria', code: '011' },
  { name: 'First City Monument Bank (FCMB)', code: '214' },
  { name: 'Guaranty Trust Bank (GTBank)', code: '058' },
  { name: 'Keystone Bank', code: '082' },
  { name: 'Kuda Bank', code: '50211' },
  { name: 'Moniepoint MFB', code: '50515' },
  { name: 'OPay Digital Services Limited (OPay)', code: '999992' },
  { name: 'PalmPay', code: '999991' },
  { name: 'Polaris Bank', code: '076' },
  { name: 'Providus Bank', code: '101' },
  { name: 'Stanbic IBTC Bank', code: '221' },
  { name: 'Sterling Bank', code: '232' },
  { name: 'Union Bank of Nigeria', code: '032' },
  { name: 'United Bank for Africa (UBA)', code: '033' },
  { name: 'Unity Bank', code: '215' },
  { name: 'Wema Bank', code: '035' },
  { name: 'Zenith Bank', code: '057' },
];

export async function GET(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';

  if (!paystackSecretKey) {
    return NextResponse.json({ success: true, banks: FALLBACK_NIGERIAN_BANKS, source: 'fallback' });
  }

  try {
    const res = await axios.get('https://api.paystack.co/bank?country=nigeria&perPage=100', {
      headers: { Authorization: `Bearer ${paystackSecretKey}` },
      timeout: 8000,
    });

    const raw = Array.isArray(res.data?.data) ? res.data.data : [];
    const seen = new Set<string>();
    const banks: BankOption[] = [];

    for (const item of raw) {
      if (!item?.active || !item?.code || !item?.name) continue;
      const key = `${item.code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      banks.push({ name: String(item.name), code: String(item.code) });
    }

    banks.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      success: true,
      banks: banks.length > 0 ? banks : FALLBACK_NIGERIAN_BANKS,
      source: 'paystack',
    });
  } catch {
    return NextResponse.json({ success: true, banks: FALLBACK_NIGERIAN_BANKS, source: 'fallback' });
  }
}
