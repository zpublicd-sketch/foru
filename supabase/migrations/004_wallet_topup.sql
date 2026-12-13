-- ============================================================================
-- LOOPA — Allow 'wallet_topup' in transactions.type CHECK constraint
-- ============================================================================

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_type_check CHECK (
    type IN (
      'rental_payment',
      'payout',
      'deposit_hold',
      'deposit_refund',
      'points_convert',
      'commission',
      'subscription',
      'resell',
      'wallet_topup'
    )
  );
