import { supabase } from '../lib/supabase';

export async function topUpWallet({ userId, amountMad, methodLabel = 'CMI Card' }) {
  if (!supabase || !userId) {
    return { ok: false, error: 'Sign in required to recharge wallet.' };
  }

  const amount = Math.round(Number(amountMad) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 20 || amount > 50000) {
    return { ok: false, error: 'Enter an amount between 20 MAD and 50,000 MAD.' };
  }

  const { data, error } = await supabase.rpc('top_up_wallet', {
    p_amount_mad: amount,
    p_method_label: methodLabel,
  });

  if (error || !data?.ok) {
    return {
      ok: false,
      error: error?.message || data?.error || 'Could not recharge wallet.',
    };
  }

  return { ok: true, newBalance: data.new_balance, added: data.added ?? amount };
}
