import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledge = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../data/medical-knowledge.json"), "utf8")
);

export const MODEL_INFO = Object.freeze({
  name: "Clinical Reasoning Engine",
  version: "4.0.0",
  type: "Adaptive explainable clinical expert system",
  method: "Structured symptom extraction + adaptive interview + weighted evidence + interaction rules + safety triage",
  trainedMachineLearningModel: false,
  externalApiRequired: false,
  scope: "Educational prototype with a limited, explicitly defined knowledge base"
});

const MAX_QUESTIONS_PER_ROUND = 4;
const MAX_CLINICAL_QUESTIONS = 8;

const SAFETY_QUESTIONS = [
  {
    id: "safety_chest",
    type: "yesno",
    priority: 100,
    text: "آیا اکنون درد یا فشار شدید یا جدید در قفسه سینه دارید، به‌ویژه اگر با تنگی نفس، تعریق سرد، تهوع یا انتشار درد به دست یا فک همراه است؟"
  },
  {
    id: "safety_breathing",
    type: "yesno",
    priority: 100,
    text: "آیا تنگی نفس شدید در حالت استراحت دارید یا صحبت کردن به دلیل کمبود نفس برایتان دشوار شده است؟"
  },
  {
    id: "safety_neurology",
    type: "yesno",
    priority: 100,
    text: "آیا ضعف یا بی‌حسی ناگهانی یک طرف بدن، افتادگی صورت یا اختلال ناگهانی در گفتار دارید؟"
  },
  {
    id: "safety_other_emergency",
    type: "yesno",
    priority: 100,
    text: "آیا غش یا کاهش هوشیاری، تشنج، خونریزی شدید، استفراغ خونی یا تورم زبان و گلو دارید؟"
  }
];

const QUESTION_BANK = {
  polydipsia: "آیا تشنگی غیرعادی و مداوم دارید یا بیشتر از معمول آب می‌نوشید؟",
  polyuria: "آیا تعداد دفعات یا حجم ادرار شما نسبت به حالت معمول بیشتر شده است؟",
  weight_loss: "آیا بدون رژیم غذایی یا تلاش عمدی، کاهش وزن داشته‌اید؟",
  fatigue: "آیا خستگی یا ضعف غیرمعمول و مداوم دارید؟",
  blurred_vision: "آیا تاری دید جدید یا متناوب را تجربه کرده‌اید؟",
  pallor: "آیا خودتان یا اطرافیانتان متوجه رنگ‌پریدگی شده‌اید؟",
  dizziness: "آیا سرگیجه یا سبکی سر دارید، به‌خصوص هنگام برخاستن؟",
  exertional_dyspnea: "آیا هنگام فعالیت معمول مانند راه رفتن یا بالا رفتن از پله دچار تنگی نفس می‌شوید؟",
  heavy_menses: "اگر قاعدگی دارید، آیا خونریزی از نظر مقدار یا مدت بیشتر از معمول است؟",
  hair_loss: "آیا ریزش موی غیرمعمول یا بیشتر از قبل دارید؟",
  cold: "آیا نسبت به اطرافیان بیشتر احساس سرما می‌کنید؟",
  constipation: "آیا یبوست جدید یا مداوم دارید؟",
  weight_gain: "آیا بدون تغییر عمده در رژیم یا فعالیت، افزایش وزن داشته‌اید؟",
  dry_skin: "آیا خشکی پوست جدید یا مداوم دارید؟",
  palpitations: "آیا تپش قلب یا احساس ضربان سریع یا نامنظم دارید؟",
  tremor: "آیا لرزش دست‌ها یا بخش دیگری از بدن را تجربه می‌کنید؟",
  heat: "آیا عدم تحمل گرما یا تعریق بیشتر از معمول دارید؟",
  anxiety: "آیا بی‌قراری یا اضطراب غیرمعمول و جدید دارید؟",
  frequent_stool: "آیا دفعات دفع مدفوع نسبت به حالت معمول بیشتر شده است؟",
  dysuria: "آیا هنگام ادرار کردن سوزش یا درد دارید؟",
  frequency: "آیا دفعات ادرار کردن بیشتر از معمول شده است؟",
  urgency: "آیا گاهی احساس فوریت و نیاز ناگهانی به ادرار دارید؟",
  suprapubic: "آیا در قسمت پایین شکم، بالای استخوان لگن، درد یا فشار احساس می‌کنید؟",
  fever: "آیا تب اندازه‌گیری‌شده یا احساس تب و داغی بدن داشته‌اید؟",
  flank: "آیا در پهلو یا پشت، در ناحیه نزدیک کلیه‌ها، درد دارید؟",
  chills: "آیا لرز یا لرز شدید داشته‌اید؟",
  urinary: "آیا سوزش ادرار، تکرر ادرار یا تغییر واضحی در ادرار دارید؟",
  nausea: "آیا حالت تهوع یا احساس نیاز به استفراغ دارید؟",
  cough: "آیا سرفه دارید؟ اگر بله، خشک است یا همراه خلط؟",
  sore_throat: "آیا گلودرد یا درد هنگام بلع دارید؟",
  rhinorrhea: "آیا آبریزش بینی، گرفتگی بینی یا عطسه دارید؟",
  myalgia: "آیا بدن‌درد یا درد عضلانی دارید؟",
  dyspnea: "آیا تنگی نفس دارید؟ اگر بله، در استراحت هم رخ می‌دهد یا فقط هنگام فعالیت؟",
  pleuritic: "آیا هنگام نفس عمیق یا سرفه، درد قفسه سینه بیشتر می‌شود؟",
  diarrhea: "آیا مدفوع شل یا آبکی و دفعات دفع بیشتر از معمول داشته‌اید؟",
  vomiting: "آیا استفراغ داشته‌اید؟ اگر بله، چند بار؟",
  cramps: "آیا دل‌پیچه یا درد کرامپی شکم دارید؟",
  thirst: "آیا تشنگی بیشتر از حالت معمول دارید؟",
  dry_mouth: "آیا دهان یا زبانتان خشک‌تر از معمول است؟",
  low_urine: "آیا مقدار ادرار شما نسبت به حالت معمول کاهش یافته است؟",
  fluid_loss: "آیا اخیراً اسهال یا استفراغ داشته‌اید؟",
  headache: "آیا سردرد دارید؟ محل درد کجاست؟",
  photophobia: "آیا نور باعث تشدید سردرد یا ناراحتی شما می‌شود؟",
  phonophobia: "آیا صداها باعث تشدید سردرد یا ناراحتی شما می‌شوند؟",
  unilateral: "آیا سردرد بیشتر در یک طرف سر است یا حالت ضربان‌دار دارد؟",
  heartburn: "آیا سوزش معده یا سوزش پشت جناغ سینه دارید؟",
  regurgitation: "آیا احساس برگشت اسید یا غذا از معده به گلو یا دهان دارید؟",
  sour_taste: "آیا مزه ترش یا تلخ در دهان احساس می‌کنید؟",
  postmeal: "آیا علائم پس از غذا خوردن یا هنگام دراز کشیدن بیشتر می‌شوند؟",
  wheeze: "آیا هنگام تنفس صدای خس‌خس یا سوت از قفسه سینه شنیده می‌شود؟",
  episodic_dyspnea: "آیا تنگی نفس به‌صورت حمله‌ای ایجاد می‌شود و سپس بهتر می‌شود؟",
  night_cough: "آیا شب‌ها یا هنگام خواب سرفه می‌کنید؟",
  trigger: "آیا ورزش، هوای سرد، گردوغبار یا بوهای تند علائم تنفسی را تشدید می‌کنند؟"
};

const CONTEXT_QUESTIONS = [
  {
    id: "context_location",
    type: "text",
    text: "محل دقیق علامت اصلی یا درد کجاست؟",
    placeholder: "مثلاً سمت راست پایین شکم، پشت سر، قفسه سینه..."
  },
  {
    id: "context_onset",
    type: "choice",
    text: "شروع علامت اصلی چگونه بوده است؟",
    options: [
      { value: "sudden", label: "ناگهانی" },
      { value: "gradual", label: "تدریجی" },
      { value: "intermittent", label: "متناوب یا حمله‌ای" },
      { value: "unknown", label: "مطمئن نیستم" }
    ]
  },
  {
    id: "context_triggers",
    type: "text",
    text: "چه چیزی علائم را بهتر یا بدتر می‌کند؟",
    placeholder: "مثلاً فعالیت، غذا خوردن، استراحت، شب‌ها..."
  }
];

function normalizeFa(value = "") {
  return String(value)
    .toLowerCase()
    .replace(/[ي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[،؛؟!,.()[\]{}:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasNegationNear(text, index, termLength) {
  const before = text.slice(Math.max(0, index - 18), index);
  const after = text.slice(index + termLength, index + termLength + 16);
  return /(?:عدم|بدون|فاقد|نه)\s*$/.test(before) ||
    /^\s*(?:ندارم|ندارد|نداریم|نیست|نیستم|نمی ?کنم|نمی ?شود|وجود ندارد)/.test(after);
}

function phraseInText(text, phrase) {
  const normalizedText = normalizeFa(text);
  const normalizedPhrase = normalizeFa(phrase);
  if (!normalizedText || !normalizedPhrase) return false;
  let from = 0;
  while (true) {
    const index = normalizedText.indexOf(normalizedPhrase, from);
    if (index < 0) return false;
    if (!hasNegationNear(normalizedText, index, normalizedPhrase.length)) return true;
    from = index + normalizedPhrase.length;
  }
}

function buildFeatureSet(patient) {
  const answers = patient.followUpAnswers || {};
  const answeredYesIds = new Set();
  const answeredNoIds = new Set();
  const answeredCriterionIds = new Set();

  for (const [key, value] of Object.entries(answers)) {
    if (!key.startsWith("criterion_")) continue;
    const criterionId = key.slice("criterion_".length);
    answeredCriterionIds.add(criterionId);
    if (value === "yes") answeredYesIds.add(criterionId);
    if (value === "no") answeredNoIds.add(criterionId);
  }

  return {
    structured: (patient.symptoms || []).map(normalizeFa),
    currentText: normalizeFa(patient.otherSymptoms || ""),
    historyText: normalizeFa(patient.medicalHistory || ""),
    answeredYesIds,
    answeredNoIds,
    answeredCriterionIds
  };
}

function evidenceMatches(patient, criterion, featureSet) {
  if (featureSet.answeredYesIds.has(criterion.id)) return true;

  if (criterion.type === "vital") {
    const actual = patient[criterion.key];
    if (actual === null || actual === undefined) return false;
    switch (criterion.op) {
      case ">=": return actual >= criterion.value;
      case "<=": return actual <= criterion.value;
      case ">": return actual > criterion.value;
      case "<": return actual < criterion.value;
      case "==": return actual === criterion.value;
      default: return false;
    }
  }

  if (criterion.type === "age") {
    const age = patient.age;
    if (age === null || age === undefined) return false;
    return criterion.op === "<" ? age < criterion.value :
      criterion.op === ">=" ? age >= criterion.value : false;
  }

  for (const term of criterion.terms || []) {
    if (featureSet.structured.some((s) => normalizeFa(s) === normalizeFa(term))) return true;
    if (phraseInText(featureSet.currentText, term)) return true;
    if (criterion.source === "history" && phraseInText(featureSet.historyText, term)) return true;
  }
  return false;
}

function getUrgency(patient, featureSet) {
  const allCurrent = `${featureSet.structured.join(" ")} ${featureSet.currentText}`;
  const emergency = [];
  const urgent = [];
  const has = (...terms) => terms.some((term) =>
    featureSet.structured.includes(normalizeFa(term)) || phraseInText(allCurrent, term)
  );

  const focalNeurology = has(
    "افتادگی صورت", "کج شدن صورت", "ضعف یک طرف بدن",
    "بی حسی یک طرف بدن", "اختلال تکلم", "اختلال ناگهانی گفتار"
  );
  const severeBreathing = has("تنگی نفس شدید", "نفس کشیدن بسیار سخت", "نمی توانم نفس بکشم", "نمی‌توانم نفس بکشم");
  const severeAllergy = has("تورم زبان", "تورم گلو", "تورم لب همراه تنگی نفس");
  const chestPain = has("درد قفسه سینه", "فشار قفسه سینه", "سنگینی قفسه سینه");
  const associatedChest = has("تعریق سرد", "غش", "بیهوشی", "تنگی نفس شدید", "درد منتشر به دست", "درد منتشر به فک");
  const severeBleeding = has("خونریزی شدید", "استفراغ خونی", "خونریزی کنترل نشده");
  const alteredConsciousness = has("بیهوشی", "کاهش سطح هوشیاری", "گیجی شدید", "تشنج");
  const thunderclap = has("سردرد ناگهانی بسیار شدید", "بدترین سردرد عمر");

  if (focalNeurology) emergency.push("علائم عصبی ناگهانی مانند ضعف یک‌طرفه یا اختلال گفتار گزارش شده است.");
  if (severeBreathing) emergency.push("تنگی نفس شدید گزارش شده است.");
  if (severeAllergy) emergency.push("تورم زبان یا گلو همراه با احتمال واکنش حساسیتی شدید گزارش شده است.");
  if (chestPain && associatedChest) emergency.push("درد قفسه سینه همراه با علامت هشدار گزارش شده است.");
  if (severeBleeding) emergency.push("خونریزی شدید یا استفراغ خونی گزارش شده است.");
  if (alteredConsciousness) emergency.push("اختلال هوشیاری یا تشنج گزارش شده است.");
  if (thunderclap) emergency.push("سردرد ناگهانی و بسیار شدید گزارش شده است.");

  if (patient.spo2 !== null && patient.spo2 <= 90) emergency.push("اشباع اکسیژن بسیار پایین گزارش شده است.");
  if (patient.systolicBP !== null && patient.systolicBP < 80) emergency.push("فشار سیستولیک بسیار پایین گزارش شده است.");
  if (patient.respiratoryRate !== null && patient.respiratoryRate >= 30) emergency.push("تعداد تنفس بسیار بالا گزارش شده است.");
  if (patient.temperatureC !== null && patient.temperatureC >= 40.5) urgent.push("تب بسیار بالا گزارش شده است.");

  if (patient.spo2 !== null && patient.spo2 > 90 && patient.spo2 <= 92) urgent.push("اشباع اکسیژن پایین‌تر از محدوده معمول گزارش شده است.");
  if (patient.systolicBP !== null && patient.systolicBP >= 180 &&
      patient.diastolicBP !== null && patient.diastolicBP >= 120) {
    urgent.push("فشار خون بسیار بالا گزارش شده است؛ به‌ویژه در صورت وجود درد قفسه سینه، تنگی نفس یا علائم عصبی نیازمند ارزیابی فوری است.");
  }
  if (patient.systolicBP !== null && patient.systolicBP < 90) urgent.push("فشار سیستولیک پایین گزارش شده است.");
  if (patient.heartRate !== null && patient.heartRate >= 150) urgent.push("ضربان قلب بسیار بالا گزارش شده است.");
  if (patient.respiratoryRate !== null && patient.respiratoryRate < 8) urgent.push("تعداد تنفس بسیار پایین گزارش شده است.");
  if (chestPain && !associatedChest) urgent.push("درد قفسه سینه نیازمند ارزیابی فوری پزشکی است.");
  if (has("درد شدید شکم", "شکم درد شدید", "مدفوع سیاه", "خون در مدفوع")) urgent.push("یکی از علائم هشدار گوارشی گزارش شده است.");
  if (has("درد پهلو") && has("تب", "لرز")) urgent.push("تب یا لرز همراه درد پهلو نیازمند ارزیابی سریع است.");

  if (patient.age < 0.25 && patient.temperatureC !== null && patient.temperatureC >= 38) {
    emergency.push("تب در شیرخوار زیر سه ماه نیازمند ارزیابی فوری پزشکی است.");
  }
  if (patient.pregnancyStatus && /باردار|احتمال بارداری/.test(patient.pregnancyStatus) &&
      has("خونریزی واژینال", "درد شدید شکم", "درد شدید لگن")) {
    urgent.push("بارداری یا احتمال بارداری همراه خونریزی یا درد شدید نیازمند ارزیابی فوری است.");
  }

  if (emergency.length) {
    return {
      level: "emergency",
      label: "اقدام اورژانسی",
      message: "همین حالا با اورژانس محل زندگی تماس بگیرید یا به نزدیک‌ترین مرکز اورژانس مراجعه کنید. برای تکمیل فرم یا دریافت تحلیل بیشتر منتظر نمانید و در صورت بدحالی خودتان رانندگی نکنید.",
      reasons: [...new Set(emergency)]
    };
  }
  if (urgent.length) {
    return {
      level: "urgent",
      label: "نیازمند ارزیابی سریع",
      message: "بهتر است امروز توسط پزشک یا مرکز درمانی ارزیابی شوید. اگر وضعیت بدتر شد، به اورژانس مراجعه کنید.",
      reasons: [...new Set(urgent)]
    };
  }
  return {
    level: "routine",
    label: "غربالگری بدون هشدار شناسایی‌شده",
    message: "در این غربالگری محدود، علامت هشدار مشخصی شناسایی نشد؛ این نتیجه بیماری جدی را رد نمی‌کند. در صورت تداوم، تشدید یا نگرانی درباره علائم با پزشک مشورت کنید.",
    reasons: []
  };
}

function getSafetyState(patient) {
  const answers = patient.followUpAnswers || {};
  const yes = SAFETY_QUESTIONS.filter((q) => answers[q.id] === "yes");
  const unsure = SAFETY_QUESTIONS.filter((q) => answers[q.id] === "unsure");
  const unanswered = SAFETY_QUESTIONS.filter((q) => !["yes", "no", "unsure"].includes(answers[q.id]));
  if (yes.length) return { state: "positive", yes, unsure, unanswered };
  if (unsure.length) return { state: "uncertain", yes, unsure, unanswered };
  if (unanswered.length) return { state: "pending", yes, unsure, unanswered };
  return { state: "clear", yes, unsure, unanswered };
}

function evaluatePattern(pattern, patient, featureSet) {
  const matched = [];
  const denied = [];
  let score = 0;
  const matchedIds = new Set();

  for (const criterion of pattern.criteria) {
    if (evidenceMatches(patient, criterion, featureSet)) {
      matched.push({ id: criterion.id, label: criterion.label, weight: criterion.weight });
      matchedIds.add(criterion.id);
      score += criterion.weight;
    } else if (featureSet.answeredNoIds.has(criterion.id)) {
      denied.push({ id: criterion.id, label: criterion.label });
    }
  }

  const interactions = [];
  for (const synergy of pattern.synergies || []) {
    if (synergy.requires.every((id) => matchedIds.has(id))) {
      score += synergy.bonus;
      interactions.push(synergy.label);
    }
  }

  const matchedCount = matched.length;
  let matchLevel = "همخوانی محدود";
  if (matchedCount >= 3 && score >= 4.5) matchLevel = "همخوانی بیشتر";
  else if (matchedCount >= 2 && score >= 2.8) matchLevel = "همخوانی متوسط";

  return { pattern, score, matched, denied, matchedIds, interactions, matchedCount };
}

function createAdaptiveQuestions(candidateRanked, featureSet, patient) {
  const answers = patient.followUpAnswers || {};
  const clinicalAnsweredCount = Object.keys(answers).filter((key) =>
    !key.startsWith("safety_")
  ).length;
  const remainingSlots = Math.max(0, MAX_CLINICAL_QUESTIONS - clinicalAnsweredCount);
  if (!remainingSlots) return [];

  const pool = new Map();
  for (const item of candidateRanked.slice(0, 5)) {
    for (const criterion of item.pattern.criteria) {
      if (criterion.type === "vital" || criterion.type === "age") continue;
      if (item.matchedIds.has(criterion.id)) continue;
      const id = `criterion_${criterion.id}`;
      if (Object.hasOwn(answers, id)) continue;
      const text = QUESTION_BANK[criterion.id] || `آیا ${criterion.label} را نیز تجربه می‌کنید؟`;
      const existing = pool.get(id);
      const candidate = {
        id,
        type: "yesno",
        text,
        priority: Number(criterion.weight || 1) + Math.min(item.score, 5) * 0.15,
        relatedPatterns: [item.pattern.title]
      };
      if (!existing) pool.set(id, candidate);
      else {
        existing.priority = Math.max(existing.priority, candidate.priority);
        existing.relatedPatterns.push(item.pattern.title);
      }
    }
  }

  const rankedQuestions = [...pool.values()]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, Math.min(MAX_QUESTIONS_PER_ROUND, remainingSlots))
    .map((q) => ({ ...q, relatedPatterns: [...new Set(q.relatedPatterns)] }));

  if (rankedQuestions.length) return rankedQuestions;

  if (candidateRanked.length === 0) {
    return CONTEXT_QUESTIONS
      .filter((q) => !Object.hasOwn(answers, q.id))
      .slice(0, Math.min(MAX_QUESTIONS_PER_ROUND, remainingSlots));
  }

  return [];
}

function createTestList(ranked) {
  const result = new Map();
  for (const item of ranked) {
    for (const test of item.pattern.tests || []) {
      const enoughCriteria = item.matchedCount >= (test.minCriteria || 1);
      const hasRequired = !test.requiresAny || test.requiresAny.some((id) => item.matchedIds.has(id));
      if (!enoughCriteria || !hasRequired) continue;

      if (!result.has(test.name)) {
        result.set(test.name, {
          name: test.name,
          reason: test.reason,
          relatedPatterns: [item.pattern.title]
        });
      } else {
        result.get(test.name).relatedPatterns.push(item.pattern.title);
      }
    }
  }
  return [...result.values()].map((item) => ({
    ...item,
    relatedPatterns: [...new Set(item.relatedPatterns)]
  })).slice(0, 8);
}

function calculateBmi(patient) {
  if (!patient.heightCm || !patient.weightKg) return null;
  return Number((patient.weightKg / ((patient.heightCm / 100) ** 2)).toFixed(1));
}

function buildMissingInformation(patient) {
  const missing = [];
  if (!patient.symptoms?.length && !patient.otherSymptoms) missing.push("هیچ علامت فعلی ثبت نشده است.");
  if (!patient.symptomDuration) missing.push("مدت و زمان شروع علائم مشخص نشده است.");
  if (patient.temperatureC === null) missing.push("دمای بدن ثبت نشده است.");
  if (!patient.medicalHistory) missing.push("سابقه بیماری‌های زمینه‌ای ثبت نشده است.");
  if (!patient.medications) missing.push("داروهای مصرفی ثبت نشده‌اند.");
  if (!patient.allergies) missing.push("حساسیت‌های دارویی یا غذایی ثبت نشده‌اند.");
  return missing;
}

function buildClinicianSummary(patient, possiblePatterns, testsToDiscuss, safetyState) {
  const lines = [
    "خلاصه آماده ارائه به پزشک — تولیدشده توسط نمونه آموزشی Clinical AI Assistant",
    `سن: ${patient.age} سال`,
    `جنسیت ثبت‌شده: ${{ female: "زن", male: "مرد", other: "سایر", unspecified: "نامشخص" }[patient.sex] || "نامشخص"}`,
    `وضعیت بارداری (در صورت ارتباط): ${patient.pregnancyStatus || "ثبت نشده / نامرتبط"}`,
    `قد: ${patient.heightCm ? `${patient.heightCm} سانتی‌متر` : "ثبت نشده"}`,
    `وزن: ${patient.weightKg ? `${patient.weightKg} کیلوگرم` : "ثبت نشده"}`,
    `مدت علائم: ${patient.symptomDuration || "ثبت نشده"}`,
    `شدت کلی گزارش‌شده: ${patient.severity}/10`,
    `علائم انتخاب‌شده: ${(patient.symptoms || []).join("، ") || "ثبت نشده"}`,
    `شرح تکمیلی علائم: ${patient.otherSymptoms || "ثبت نشده"}`,
    `سوابق پزشکی: ${patient.medicalHistory || "ثبت نشده"}`,
    `داروها: ${patient.medications || "ثبت نشده"}`,
    `حساسیت‌ها: ${patient.allergies || "ثبت نشده"}`
  ];

  const vitals = [
    patient.temperatureC !== null ? `دما ${patient.temperatureC}°C` : null,
    patient.systolicBP !== null && patient.diastolicBP !== null ? `فشارخون ${patient.systolicBP}/${patient.diastolicBP}` : null,
    patient.heartRate !== null ? `ضربان ${patient.heartRate}/min` : null,
    patient.respiratoryRate !== null ? `تنفس ${patient.respiratoryRate}/min` : null,
    patient.spo2 !== null ? `SpO₂ ${patient.spo2}%` : null
  ].filter(Boolean);
  lines.push(`علائم حیاتی: ${vitals.join("؛ ") || "ثبت نشده"}`);

  const answers = patient.followUpAnswers || {};
  const followupNotes = Object.entries(answers)
    .filter(([key, value]) => !key.startsWith("safety_") && value && key.startsWith("criterion_"))
    .map(([key, value]) => {
      const criterionId = key.slice("criterion_".length);
      const question = QUESTION_BANK[criterionId] || criterionId;
      const answerLabel = value === "yes" ? "بله" : value === "no" ? "خیر" : "مطمئن نیستم";
      return `${question} پاسخ: ${answerLabel}`;
    });
  const contextNotes = Object.entries(answers)
    .filter(([key, value]) => !key.startsWith("safety_") && !key.startsWith("criterion_") && value)
    .map(([key, value]) => {
      const question = CONTEXT_QUESTIONS.find((q) => q.id === key);
      const label = question?.text || key;
      const choice = question?.options?.find((o) => o.value === value)?.label;
      return `${label} ${choice || value}`;
    });
  if (followupNotes.length || contextNotes.length) {
    lines.push(`پاسخ‌های تکمیلی: ${[...followupNotes, ...contextNotes].join("؛ ")}`);
  }

  if (possiblePatterns.length) {
    lines.push(`الگوهای افتراقی قابل بررسی: ${possiblePatterns.map((p) => p.title).join("؛ ")}`);
  }
  if (testsToDiscuss.length) {
    lines.push(`بررسی‌های قابل گفت‌وگو با پزشک: ${testsToDiscuss.map((t) => t.name).join("؛ ")}`);
  }
  if (safetyState?.state === "clear") lines.push("پاسخ به پرسش‌های غربالگری هشدار: همه موارد منفی گزارش شده‌اند.");
  lines.push("توجه: این خلاصه جایگزین شرح حال‌گیری، معاینه و قضاوت پزشک نیست.");
  return lines.join("\n");
}

function emergencyResult(urgency, patient) {
  return {
    model: MODEL_INFO,
    generatedAt: new Date().toISOString(),
    stage: "emergency",
    urgency,
    possiblePatterns: [],
    testsToDiscuss: [],
    followUpQuestions: [],
    missingInformation: [],
    bmi: calculateBmi(patient),
    summaryForClinician: `${buildClinicianSummary(patient, [], [], null)}\nعلائم هشدار شناسایی‌شده: ${(urgency.reasons || []).join("؛ ")}`,
    analysisNote: "به دلیل شناسایی علامت هشدار، رتبه‌بندی الگوهای معمول و پیشنهاد بررسی‌های غیراورژانسی متوقف شد."
  };
}

export function analyzePatient(patient) {
  const featureSet = buildFeatureSet(patient);
  const symptomUrgency = getUrgency(patient, featureSet);

  if (symptomUrgency.level === "emergency") return emergencyResult(symptomUrgency, patient);

  if (symptomUrgency.level === "urgent") {
    const evaluated = knowledge.patterns
      .map((pattern) => evaluatePattern(pattern, patient, featureSet))
      .filter((item) => item.matchedCount >= 2 && item.score >= 2.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    const possiblePatterns = evaluated.map((item) => ({
      id: item.pattern.id,
      title: item.pattern.title,
      description: item.pattern.description,
      matchLevel: item.matchLevel,
      supportingEvidence: item.matched.map((m) => m.label),
      reportedAbsentEvidence: item.denied.map((m) => m.label),
      interactionEvidence: item.interactions,
      interpretation: "این الگو فقط برای گفت‌وگو با پزشک مطرح شده و تشخیص قطعی یا احتمال عددی ابتلا نیست."
    }));
    return {
      model: MODEL_INFO,
      generatedAt: new Date().toISOString(),
      stage: "urgent_review",
      urgency: symptomUrgency,
      possiblePatterns,
      testsToDiscuss: [],
      followUpQuestions: [],
      missingInformation: buildMissingInformation(patient),
      bmi: calculateBmi(patient),
      summaryForClinician: `${buildClinicianSummary(patient, possiblePatterns, [], null)}\nهشدارهای نیازمند ارزیابی سریع: ${symptomUrgency.reasons.join("؛ ")}`,
      analysisNote: "به دلیل وجود نشانه نیازمند ارزیابی سریع، پیشنهاد آزمایش‌های معمول و پرسش‌های تکمیلی سامانه متوقف شده است. ابتدا ارزیابی حضوری پزشکی انجام شود."
    };
  }

  const safetyState = getSafetyState(patient);
  if (safetyState.state === "positive") {
    const reasons = safetyState.yes.map((q) => `پاسخ مثبت به پرسش هشدار: ${q.text}`);
    return emergencyResult({
      level: "emergency",
      label: "پاسخ مثبت به علامت هشدار",
      message: "پاسخ شما نشان‌دهنده احتمال یک وضعیت اورژانسی است. همین حالا با اورژانس محل زندگی تماس بگیرید یا به نزدیک‌ترین مرکز اورژانس مراجعه کنید. برای ادامه پرسش‌ها منتظر نمانید.",
      reasons
    }, patient);
  }

  if (safetyState.state === "uncertain") {
    const urgency = {
      level: "urgent",
      label: "وضعیت هشدار هنوز روشن نیست",
      message: "به دلیل نامطمئن بودن پاسخ یکی از پرسش‌های ایمنی، سامانه نمی‌تواند وضعیت اورژانسی را رد کند. اگر احتمال وجود علامت هشدار هست یا حالتان نامساعد است، فوراً از خدمات درمانی کمک بگیرید.",
      reasons: safetyState.unsure.map((q) => `پاسخ نامطمئن: ${q.text}`)
    };
    return {
      model: MODEL_INFO,
      generatedAt: new Date().toISOString(),
      stage: "safety_uncertain",
      urgency,
      possiblePatterns: [],
      testsToDiscuss: [],
      followUpQuestions: [],
      missingInformation: buildMissingInformation(patient),
      bmi: calculateBmi(patient),
      summaryForClinician: "پاسخ‌های غربالگری ایمنی کامل یا قطعی نیستند؛ ارزیابی بالینی مقدم است.",
      analysisNote: "برای جلوگیری از اطمینان‌بخشی نادرست، تا روشن شدن وضعیت هشدار، رتبه‌بندی تشخیصی و پیشنهاد آزمایش نمایش داده نمی‌شود."
    };
  }

  if (safetyState.state === "pending") {
    return {
      model: MODEL_INFO,
      generatedAt: new Date().toISOString(),
      stage: "safety_screen",
      urgency: {
        level: "screening_pending",
        label: "ابتدا غربالگری ایمنی را تکمیل کنید",
        message: "پیش از بررسی الگوهای معمول، لطفاً به پرسش‌های زیر پاسخ دهید. اگر هرکدام از علائم شدید یا ناگهانی را همین حالا دارید، منتظر سامانه نمانید و با اورژانس تماس بگیرید.",
        reasons: []
      },
      possiblePatterns: [],
      testsToDiscuss: [],
      followUpQuestions: safetyState.unanswered,
      missingInformation: buildMissingInformation(patient),
      bmi: calculateBmi(patient),
      summaryForClinician: "غربالگری علائم هشدار هنوز تکمیل نشده است.",
      analysisNote: "تا تکمیل غربالگری ایمنی، سامانه تشخیص‌های افتراقی یا پیشنهاد آزمایش ارائه نمی‌کند."
    };
  }

  const allEvaluated = knowledge.patterns
    .map((pattern) => evaluatePattern(pattern, patient, featureSet))
    .sort((a, b) => b.score - a.score);

  // Only patterns with at least two matching criteria or one strong criterion
  // can drive targeted questions; this avoids asking unrelated questions from
  // weak, incidental overlaps.
  const candidateRanked = allEvaluated
    .filter((item) => item.matchedCount >= 2 || (item.matchedCount === 1 && item.score >= 2.5))
    .slice(0, 3);
  const ranked = allEvaluated
    .filter((item) => item.matchedCount >= 2 && item.score >= 2.5)
    .slice(0, 5);

  const possiblePatterns = ranked.map((item) => ({
    id: item.pattern.id,
    title: item.pattern.title,
    description: item.pattern.description,
    matchLevel: item.matchLevel,
    supportingEvidence: item.matched.map((m) => m.label),
    reportedAbsentEvidence: item.denied.map((m) => m.label),
    interactionEvidence: item.interactions,
    interpretation: "این الگو فقط برای بررسی افتراقی و گفت‌وگو با پزشک مطرح شده است؛ تشخیص قطعی یا احتمال عددی ابتلا نیست."
  }));

  const followUpQuestions = createAdaptiveQuestions(candidateRanked, featureSet, patient);
  const stage = followUpQuestions.length ? "clinical_followup" : "complete";
  const testsToDiscuss = stage === "complete" ? createTestList(ranked) : [];
  const bmi = calculateBmi(patient);
  const missingInformation = buildMissingInformation(patient);

  return {
    model: MODEL_INFO,
    generatedAt: new Date().toISOString(),
    stage,
    urgency: symptomUrgency,
    possiblePatterns,
    testsToDiscuss,
    followUpQuestions,
    missingInformation,
    bmi,
    summaryForClinician: buildClinicianSummary(patient, possiblePatterns, testsToDiscuss, safetyState),
    analysisNote: stage === "clinical_followup"
      ? "این نتایج موقت هستند. سامانه بر اساس الگوهای اولیه، پرسش‌های تکمیلی انتخاب کرده است؛ پس از ثبت پاسخ‌ها تحلیل دوباره انجام می‌شود."
      : ranked.length
        ? "الگوها پس از غربالگری ایمنی و پاسخ به پرسش‌های تکمیلی، بر اساس شواهد ثبت‌شده مرتب شده‌اند. ترتیب فهرست به معنی احتمال عددی یا تشخیص قطعی نیست."
        : "با اطلاعات فعلی، الگوی کافی از دانش محدود سامانه به دست نیامد. این موضوع بیماری را رد نمی‌کند؛ شرح حال، معاینه و قضاوت پزشک اهمیت دارد."
  };
}

export function getModelInfo() {
  return MODEL_INFO;
}
