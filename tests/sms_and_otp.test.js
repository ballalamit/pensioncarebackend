const test = require('node:test');
const assert = require('node:assert/strict');
const TatatelSmsProvider = require('../src/modules/auth/sms/tatatelSms.provider');
const { formatOtpMessage } = require('../src/modules/auth/sms/smsProvider.factory');
const { hashToken } = require('../src/core/utils/crypto.util');

test('formatOtpMessage builds DLT-compliant OTP message', () => {
  const msg = formatOtpMessage('654321', 600);
  assert.equal(
    msg,
    'Your OTP for login is 654321. Please do not share this code with anyone. It is valid for 10 minutes. MMRDA'
  );
});

test('TatatelSmsProvider formats exact query parameters and handles gateway errors', async () => {
  const originalFetch = global.fetch;
  let capturedUrl = null;

  global.fetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      text: async () => JSON.stringify({ status: 'success', jobId: '12345' }),
    };
  };

  try {
    const provider = new TatatelSmsProvider(
      {
        url: 'https://smsgw.tatatel.co.in:9095/campaignService/campaigns/qs',
        user: 'MUMMETRO',
        password: 'TestPassword@1',
        sender: 'MMRDA',
        peId: '1101549620000073985',
        templateId: '1607100000000350609',
      },
      ''
    );

    const result = await provider.sendOtpSms({
      mobileNumber: '9876543210',
      message: formatOtpMessage('654321', 600),
    });

    assert.equal(result.delivered, true);
    assert.equal(result.recipient, '919876543210');

    const parsed = new URL(capturedUrl);
    assert.equal(parsed.searchParams.get('recipient'), '919876543210');
    assert.equal(parsed.searchParams.get('dr'), 'false');
    assert.equal(parsed.searchParams.get('sender'), 'MMRDA');
    assert.equal(parsed.searchParams.get('PE_ID'), '1101549620000073985');
    assert.equal(parsed.searchParams.get('Template_ID'), '1607100000000350609');
    assert.equal(
      parsed.searchParams.get('msg'),
      'Your OTP for login is 654321. Please do not share this code with anyone. It is valid for 10 minutes. MMRDA'
    );

    global.fetch = async () => ({
      ok: false,
      text: async () => 'error: invalid credentials',
    });

    await assert.rejects(
      () => provider.sendOtpSms({ mobileNumber: '9876543210', message: 'test' }),
      (err) => err.code === 'SMS_DELIVERY_FAILED' && err.statusCode === 502
    );

    let redirectedUrl = null;
    global.fetch = async (url) => {
      redirectedUrl = url;
      return { ok: true, text: async () => 'OK' };
    };
    const uatProvider = new TatatelSmsProvider(
      {
        url: 'https://smsgw.tatatel.co.in:9095/campaignService/campaigns/qs',
        user: 'MUMMETRO',
        password: 'TestPassword@1',
        sender: 'MMRDA',
        peId: '1101549620000073985',
        templateId: '1607100000000350609',
      },
      '9168277239'
    );
    const redirectedRes = await uatProvider.sendOtpSms({
      mobileNumber: '9876543211',
      message: formatOtpMessage('112233', 600),
    });
    assert.equal(redirectedRes.recipient, '919168277239');
    assert.equal(new URL(redirectedUrl).searchParams.get('recipient'), '919168277239');
  } finally {
    global.fetch = originalFetch;
  }
});

test('OTP hash matches SHA-256 hex digest length for dbo.otp.OTP', () => {
  const digest = hashToken('482913');
  assert.equal(digest.length, 64);
  assert.notEqual(digest, '482913');
});
