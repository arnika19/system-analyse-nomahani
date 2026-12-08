const SEX_VALUES = new Set(["female", "male", "other", "unspecified"]);
const FOLLOW_UP_VALUES = new Set(["yes", "no", "unsure"]);

function parseOptionalNumber(value, name, min, max, errors) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    errors.push(`${name} باید عددی بین ${min} و ${max} باشد.`);
    return null;
  }
  return n;
}

const safeString = (value, max = 1200) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function validateFollowUpAnswers(value, errors) {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    errors.push("ساختار پاسخ‌های تکمیلی معتبر نیست.");
    return {};
  }
  const entries = Object.entries(value).slice(0, 24);
  const answers = {};
  for (const [key, answer] of entries) {
    if (!/^[a-z0-9_]{1,80}$/i.test(key)) {
      errors.push("شناسه یکی از پاسخ‌های تکمیلی معتبر نیست.");
      continue;
    }
    if (key.startsWith("safety_") || key.startsWith("criterion_")) {
      if (!FOLLOW_UP_VALUES.has(answer)) {
        errors.push("پاسخ پرسش‌های بله/خیر باید یکی از گزینه‌های بله، خیر یا مطمئن نیستم باشد.");
        continue;
      }
      answers[key] = answer;
    } else {
      answers[key] = safeString(answer, 400);
    }
  }
  return answers;
}

export function validatePatientInput(body) {
  const errors = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["ساختار اطلاعات ارسالی معتبر نیست."] };
  }

  const age = parseOptionalNumber(body.age, "سن", 0, 120, errors);
  if (age === null) errors.push("وارد کردن سن ضروری است.");

  const followUpAnswers = validateFollowUpAnswers(body.followUpAnswers, errors);
  const patient = {
    age,
    sex: SEX_VALUES.has(body.sex) ? body.sex : "unspecified",
    pregnancyStatus: safeString(body.pregnancyStatus, 80),
    heightCm: parseOptionalNumber(body.heightCm, "قد", 30, 250, errors),
    weightKg: parseOptionalNumber(body.weightKg, "وزن", 1, 350, errors),
    temperatureC: parseOptionalNumber(body.temperatureC, "دمای بدن", 30, 45, errors),
    systolicBP: parseOptionalNumber(body.systolicBP, "فشار سیستولیک", 50, 280, errors),
    diastolicBP: parseOptionalNumber(body.diastolicBP, "فشار دیاستولیک", 30, 180, errors),
    heartRate: parseOptionalNumber(body.heartRate, "ضربان قلب", 20, 250, errors),
    respiratoryRate: parseOptionalNumber(body.respiratoryRate, "تعداد تنفس", 4, 70, errors),
    spo2: parseOptionalNumber(body.spo2, "اکسیژن خون", 50, 100, errors),
    severity: parseOptionalNumber(body.severity, "شدت علائم", 1, 10, errors) ?? 5,
    symptomDuration: safeString(body.symptomDuration, 100),
    symptoms: Array.isArray(body.symptoms)
      ? body.symptoms.filter((v) => typeof v === "string").slice(0, 40).map((v) => safeString(v, 100))
      : [],
    otherSymptoms: safeString(body.otherSymptoms, 1500),
    medicalHistory: safeString(body.medicalHistory, 1200),
    medications: safeString(body.medications, 800),
    allergies: safeString(body.allergies, 500),
    followUpAnswers
  };

  if (body.privacyConsent !== true) errors.push("تأیید اطلاعیه حریم خصوصی الزامی است.");
  if (patient.systolicBP !== null && patient.diastolicBP !== null &&
      patient.systolicBP <= patient.diastolicBP) {
    errors.push("فشار سیستولیک باید از فشار دیاستولیک بیشتر باشد.");
  }

  return errors.length ? { ok: false, errors } : { ok: true, patient };
}
