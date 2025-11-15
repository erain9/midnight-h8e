const HEX_REGEX = /^[0-9a-f]+$/i;
const DIGIT_REGEX = /^\d+$/;

const requireObject = (value, label) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value;
};

const requireString = (value, label) => {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed.length) {
    throw new Error(`${label} is required.`);
  }
  return trimmed;
};

const requireHexString = (value, label) => {
  const normalized = requireString(value, label).toLowerCase();
  if (!HEX_REGEX.test(normalized)) {
    throw new Error(`${label} must be a hexadecimal string.`);
  }
  if (normalized.length % 2 !== 0) {
    throw new Error(`${label} must contain an even number of characters.`);
  }
  return normalized;
};

const requireDigitString = (value, label) => {
  const normalized = requireString(value, label);
  if (!DIGIT_REGEX.test(normalized)) {
    throw new Error(`${label} must contain only digits.`);
  }
  return normalized;
};

export const sanitizePersistedRecordInput = (payload) => {
  const body = requireObject(payload, 'Request body');

  const patientIdHex = requireHexString(body.patientId ?? body.patientIdHex, 'patientId');
  const commitmentHex = requireHexString(body.commitmentHex, 'commitmentHex');
  const nonceHex = requireHexString(body.nonceHex, 'nonceHex');

  const record = requireObject(body.record, 'record');
  const name = requireString(record.name, 'record.name');
  const birthday = requireObject(record.birthday, 'record.birthday');
  const year = requireDigitString(birthday.year, 'record.birthday.year');
  const month = requireDigitString(birthday.month, 'record.birthday.month');
  const day = requireDigitString(birthday.day, 'record.birthday.day');

  const sanitizedEntry = {
    patientId: patientIdHex,
    commitmentHex,
    nonceHex,
    updatedAt: new Date().toISOString(),
    record: {
      name,
      birthday: { year, month, day },
    },
  };

  return { patientIdHex, entry: sanitizedEntry };
};

