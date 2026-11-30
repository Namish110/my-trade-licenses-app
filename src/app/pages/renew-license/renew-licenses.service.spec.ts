import { renewalSteps, RenewalProgress, RenewalStage } from './renew-licenses.service';

const r = (stage: RenewalStage): RenewalProgress => ({
  renewalId: 1, draftLicenceApplicationID: 2, stage, years: 1,
  renewalFrom: '', renewalTo: '', startedOn: '', paidOn: null, amountPaid: null,
  provisionalValidUntil: null, finalLicenceApplicationID: null, finalApplicationNumber: null, finalStatusName: null,
});

describe('renewalSteps', () => {
  const states = (stage: RenewalStage | null) => renewalSteps(stage ? r(stage) : null).map((s) => s.state);

  it('uses the five steps of the renewal workflow', () => {
    expect(renewalSteps(null).map((s) => s.label)).toEqual([
      'Renewal Initiated', 'Payment Completed', 'Provisionally Renewed (90 Days)', 'Under Verification', 'Final Approval',
    ]);
  });

  it.each([
    ['Draft', ['done', 'current', 'pending', 'pending', 'pending']],
    ['PaymentCompleted', ['done', 'done', 'current', 'pending', 'pending']],
    ['Provisional', ['done', 'done', 'current', 'pending', 'pending']], // as on the reference screen
    ['UnderVerification', ['done', 'done', 'done', 'current', 'pending']],
    ['Approved', ['done', 'done', 'done', 'done', 'done']],
    ['Rejected', ['done', 'done', 'done', 'done', 'failed']],
  ] as [RenewalStage, string[]][])('%s', (stage, expected) => {
    expect(states(stage)).toEqual(expected);
  });

  it('shows nothing done when there is no renewal', () => {
    expect(states(null)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending']);
  });
});
