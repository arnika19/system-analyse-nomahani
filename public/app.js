const form = document.getElementById("patient-form");
const resultsSection = document.getElementById("results");
const resultContent = document.getElementById("result-content");
const errorBox = document.getElementById("form-error");
const button = document.getElementById("analyze-button");

let activePatientPayload = null;
let activeFollowUpAnswers = {};

async function readJsonResponse(response, context = "درخواست") {
  const raw = await response.text();
  if (!raw.trim()) {
    throw new Error(
      `سرور برای ${context} پاسخ خالی فرستاد (HTTP ${response.status}). ` +
      "مطمئن شوید بک‌اند با دستور npm start اجرا شده و صفحه را از localhost:3000 باز کرده‌اید."
    );
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    const contentType = response.headers.get("content-type") || "نامشخص";
    throw new Error(
      `پاسخ سرور برای ${context} JSON معتبر نیست (HTTP ${response.status}، نوع محتوا: ${contentType}). ` +
      `ابتدای پاسخ: ${raw.slice(0, 160)}`
    );
  }

  if (!response.ok) {
    throw new Error(
      [data.error || `خطای سرور (HTTP ${response.status})`, ...(data.details || [])]
        .filter(Boolean).join(" ")
    );
  }
  return data;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

function readForm() {
  const fd = new FormData(form);
  return {
    age: fd.get("age"),
    sex: fd.get("sex"),
    pregnancyStatus: fd.get("pregnancyStatus"),
    heightCm: fd.get("heightCm"),
    weightKg: fd.get("weightKg"),
    temperatureC: fd.get("temperatureC"),
    systolicBP: fd.get("systolicBP"),
    diastolicBP: fd.get("diastolicBP"),
    heartRate: fd.get("heartRate"),
    respiratoryRate: fd.get("respiratoryRate"),
    spo2: fd.get("spo2"),
    symptoms: fd.getAll("symptoms"),
    symptomDuration: fd.get("symptomDuration"),
    severity: fd.get("severity"),
    otherSymptoms: fd.get("otherSymptoms"),
    medicalHistory: fd.get("medicalHistory"),
    medications: fd.get("medications"),
    allergies: fd.get("allergies"),
    privacyConsent: form.elements.privacyConsent.checked
  };
}

function ul(items) {
  if (!items?.length) return "<p>موردی ثبت نشده است.</p>";
  return `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
}

function renderQuestions(questions, stage) {
  if (!questions?.length) return "";
  const title = stage === "safety_screen" ? "پرسش‌های ایمنی" : "پرسش‌های تکمیلی هوشمند";
  const intro = stage === "safety_screen"
    ? "این پرسش‌ها برای شناسایی علائم هشدار هستند. اگر پاسخ یک مورد بله است، منتظر ادامه سامانه نمانید."
    : "بر اساس علائم و الگوهای اولیه، این سؤال‌ها انتخاب شده‌اند. پاسخ‌ها به محدود کردن گزینه‌های قابل بررسی کمک می‌کنند.";

  const fields = questions.map((q, index) => {
    let control = "";
    if (q.type === "text") {
      control = `<textarea data-followup-id="${esc(q.id)}" rows="2" maxlength="400" placeholder="${esc(q.placeholder || "پاسخ خود را بنویسید...")}"></textarea>`;
    } else {
      const options = q.type === "choice"
        ? (q.options || []).map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")
        : `<option value="yes">بله</option><option value="no">خیر</option><option value="unsure">مطمئن نیستم</option>`;
      control = `<select data-followup-id="${esc(q.id)}"><option value="">انتخاب پاسخ</option>${options}</select>`;
    }
    const related = q.relatedPatterns?.length
      ? `<small class="question-related">مرتبط با: ${esc(q.relatedPatterns.join("، "))}</small>` : "";
    return `<label class="followup-question"><span class="question-number">${index + 1}</span><span class="question-body"><strong>${esc(q.text)}</strong>${control}${related}</span></label>`;
  }).join("");

  return `<section class="followup-panel" id="followup-panel">
    <div class="followup-heading"><span class="followup-icon">?</span><div><h3>${title}</h3><p>${intro}</p></div></div>
    <div class="followup-list">${fields}</div>
    <p class="followup-error" id="followup-error" role="alert" hidden>لطفاً به همه پرسش‌ها پاسخ دهید. اگر پاسخ را نمی‌دانید، گزینه «مطمئن نیستم» را انتخاب کنید.</p>
    <button class="primary-button followup-submit" id="continue-analysis" type="button">ثبت پاسخ‌ها و ادامه تحلیل</button>
    <p class="followup-footnote">پاسخ‌ها برای تکمیل شرح حال در همین نشست استفاده می‌شوند و در این نسخه ذخیره یا به سرویس خارجی ارسال نمی‌شوند.</p>
  </section>`;
}

function render(payload) {
  const r = payload.result;
  const urgency = r.urgency || {};
  const urgencyHtml = `
    <div class="urgency ${esc(urgency.level || "routine")}">
      <h3>${esc(urgency.label || "نتیجه غربالگری")}</h3>
      <p>${esc(urgency.message || "")}</p>
      ${ul(urgency.reasons || [])}
    </div>`;

  const isPreliminary = r.stage === "clinical_followup";
  const patterns = r.possiblePatterns?.length
    ? `<div class="pattern-list">${r.possiblePatterns.map((p) => `
        <article class="pattern-item">
          <strong>${esc(p.title)}</strong>
          <p>${esc(p.description)}</p>
          <span class="match-label">${esc(p.matchLevel)}</span>
          <p><b>شواهد موافق:</b> ${esc((p.supportingEvidence || []).join("، "))}</p>
          ${p.reportedAbsentEvidence?.length ? `<p><b>مواردی که بیمار رد کرده:</b> ${esc(p.reportedAbsentEvidence.join("، "))}</p>` : ""}
          ${p.interactionEvidence?.length ? `<p><b>ترکیب شواهد:</b> ${esc(p.interactionEvidence.join("، "))}</p>` : ""}
          <p>${esc(p.interpretation)}</p>
        </article>`).join("")}</div>`
    : "<p>با اطلاعات فعلی، الگوی کافی از دانش محدود سامانه به دست نیامد. این موضوع هیچ بیماری را به‌طور قطعی رد نمی‌کند.</p>";

  const tests = r.testsToDiscuss?.length
    ? `<div class="test-list">${r.testsToDiscuss.map((t) => `
        <article class="test-item">
          <strong>${esc(t.name)}</strong>
          <p>${esc(t.reason)}</p>
          <p><b>مرتبط با:</b> ${esc((t.relatedPatterns || []).join("، "))}</p>
        </article>`).join("")}</div><p class="test-disclaimer">این موارد فقط برای گفت‌وگو با پزشک هستند؛ انجام یا تفسیر آن‌ها باید با تصمیم پزشک و با توجه به معاینه و شرایط فرد باشد.</p>`
    : "<p>در این مرحله آزمایش مشخصی پیشنهاد نشده است. پزشک پس از بررسی شرح حال و معاینه درباره نیاز به آزمایش تصمیم می‌گیرد.</p>";

  const bmi = r.bmi === null ? "قد و وزن برای محاسبه BMI وارد نشده‌اند." : `BMI محاسبه‌شده: ${esc(r.bmi)}؛ این عدد به‌تنهایی ابزار تشخیص بیماری نیست.`;
  const time = new Date(r.generatedAt).toLocaleString("fa-IR");
  const stageLabel = r.stage === "safety_screen" ? "مرحله غربالگری ایمنی"
    : r.stage === "clinical_followup" ? "تحلیل اولیه و پرسش‌های تکمیلی"
    : r.stage === "urgent_review" ? "نیازمند ارزیابی سریع"
    : r.stage === "emergency" ? "هشدار اورژانسی"
    : r.stage === "safety_uncertain" ? "وضعیت ایمنی نامشخص"
    : "گزارش تحلیل تکمیل‌شده";
  const followupHtml = renderQuestions(r.followUpQuestions || [], r.stage);
  const summaryHtml = r.summaryForClinician
    ? `<article class="result-card summary-card"><div class="summary-header"><h3>خلاصه قابل ارائه به پزشک</h3><button class="secondary-button" id="copy-summary" type="button">کپی خلاصه</button></div><pre>${esc(r.summaryForClinician)}</pre></article>`
    : "";

  resultContent.innerHTML = `
    <div class="results-header"><div><span class="eyebrow">${esc(stageLabel)}</span><h2>نتیجه بررسی اطلاعات</h2><p>زمان گزارش: ${esc(time)}</p></div><button class="secondary-button print-button" id="print-report" type="button">چاپ گزارش</button></div>
    ${urgencyHtml}
    ${followupHtml}
    <div class="result-grid">
      <article class="result-card"><h3>${isPreliminary ? "الگوهای اولیه قابل بررسی" : "الگوهای بالینی قابل بررسی"}</h3>${patterns}</article>
      <article class="result-card"><h3>بررسی‌های قابل گفت‌وگو با پزشک</h3>${tests}</article>
      <article class="result-card"><h3>اطلاعات ناقص</h3>${ul(r.missingInformation || [])}<p class="bmi-line">${bmi}</p></article>
      <article class="result-card limitations"><h3>روش تحلیل و محدودیت‌ها</h3>
        <p>${esc(r.model?.name || "Clinical Reasoning Engine")} · نسخه ${esc(r.model?.version || "")}</p>
        <p>روش: استخراج ویژگی، پرسش‌گری تطبیقی، امتیازدهی شواهد، قواعد ترکیبی و غربالگری ایمنی.</p>
        <p>${esc(r.analysisNote || "")}</p>
        <p>این سامانه مدل یادگیری ماشین آموزش‌دیده و اعتبارسنجی‌شده روی پرونده‌های واقعی نیست. سطح همخوانی، احتمال عددی ابتلا محسوب نمی‌شود.</p>
      </article>
      ${summaryHtml}
    </div>`;

  resultsSection.hidden = false;
  document.getElementById("print-report")?.addEventListener("click", () => window.print());
  document.getElementById("copy-summary")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(r.summaryForClinician || "");
      const copyButton = document.getElementById("copy-summary");
      if (copyButton) copyButton.textContent = "کپی شد";
    } catch {
      const copyButton = document.getElementById("copy-summary");
      if (copyButton) copyButton.textContent = "کپی در دسترس نیست";
    }
  });
  document.getElementById("continue-analysis")?.addEventListener("click", continueAnalysis);
  resultsSection.scrollIntoView({ behavior:"smooth", block:"start" });
}

async function requestAnalysis(context = "تحلیل اطلاعات بیمار") {
  const isFollowupRequest = context !== "تحلیل اطلاعات بیمار";
  const submitButton = isFollowupRequest ? document.getElementById("continue-analysis") : button;
  if (submitButton) submitButton.disabled = true;
  if (!isFollowupRequest && button) {
    const label = button.querySelector(".button-label");
    if (label) label.textContent = "موتور هوشمند در حال تحلیل است...";
  }

  try {
    if (window.location.protocol === "file:") {
      throw new Error("این صفحه مستقیماً از روی فایل باز شده است. ابتدا در پوشه پروژه دستور npm start را اجرا کنید و سپس http://localhost:3000 را باز کنید.");
    }
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        ...activePatientPayload,
        followUpAnswers: activeFollowUpAnswers
      })
    });
    const data = await readJsonResponse(response, context);
    if (!data.ok) throw new Error(data.error || "تحلیل انجام نشد.");
    render(data);
  } catch (error) {
    const followupError = document.getElementById("followup-error");
    if (followupError) {
      followupError.textContent = error.message || "خطا در ارتباط با سرور.";
      followupError.hidden = false;
    } else if (errorBox) {
      errorBox.textContent = error.message || "خطا در ارتباط با سرور.";
      errorBox.hidden = false;
    } else {
      alert(error.message || "خطا در ارتباط با سرور.");
    }
  } finally {
    if (button) {
      button.disabled = false;
      const label = button.querySelector(".button-label");
      if (label) label.textContent = "تحلیل اطلاعات بیمار";
    }
    const continueButton = document.getElementById("continue-analysis");
    if (continueButton) continueButton.disabled = false;
  }
}

async function continueAnalysis() {
  const fields = [...resultContent.querySelectorAll("[data-followup-id]")];
  const answers = {};
  const isSafetyStage = fields.some((field) => field.dataset.followupId.startsWith("safety_"));
  const hasPositiveSafetyAnswer = fields.some((field) =>
    field.dataset.followupId.startsWith("safety_") && field.value === "yes"
  );

  for (const field of fields) {
    const value = field.value.trim();
    // A positive emergency-screen answer must be actionable immediately;
    // the user must not have to finish the remaining safety questions.
    if (!value && !(isSafetyStage && hasPositiveSafetyAnswer)) {
      const error = document.getElementById("followup-error");
      if (error) error.hidden = false;
      field.focus();
      return;
    }
    if (value) answers[field.dataset.followupId] = value;
  }
  activeFollowUpAnswers = { ...activeFollowUpAnswers, ...answers };
  await requestAnalysis("تحلیل مجدد با پاسخ‌های تکمیلی");
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (errorBox) { errorBox.hidden = true; errorBox.textContent = ""; }
  if (!form.reportValidity()) return;

  const payload = readForm();
  if (!payload.privacyConsent) {
    if (errorBox) { errorBox.textContent = "تأیید اطلاعیه حریم خصوصی الزامی است."; errorBox.hidden = false; }
    return;
  }

  activePatientPayload = payload;
  activeFollowUpAnswers = {};
  await requestAnalysis();
});

document.getElementById("severity")?.addEventListener("input", (event) => {
  const output = document.getElementById("severity-value");
  if (output) output.textContent = `${event.target.value} از ۱۰`;
});

form?.addEventListener("reset", () => {
  activePatientPayload = null;
  activeFollowUpAnswers = {};
  if (resultsSection) resultsSection.hidden = true;
  if (errorBox) errorBox.hidden = true;
});

async function healthCheck() {
  const status = document.getElementById("status-text");
  const dot = document.getElementById("status-dot");
  try {
    if (window.location.protocol === "file:") {
      throw new Error("صفحه باید از طریق سرور Node.js باز شود.");
    }
    const response = await fetch("/api/health", { headers: { "Accept": "application/json" } });
    const data = await readJsonResponse(response, "بررسی اتصال");
    if (status) status.textContent = data.ok
      ? `سرور فعال · موتور تطبیقی نسخه ${data.model?.version || ""}`
      : "خطا در سرویس";
    if (dot && data.ok) dot.classList.add("online");
  } catch (error) {
    if (status) status.textContent = error.message || "اتصال به سرور برقرار نیست";
    if (dot) dot.classList.remove("online");
  }
}
healthCheck();
