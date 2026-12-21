// Сэтгэлийн Одод — тестийн оноо тооцоолох дүрэм.
import type { TestQuestion, TestScale, TestScoring } from '../../shared/src/types';

export interface ScoreResult {
  score: number;
  maxScore: number;
  resultTitle: string;
  resultDescription: string;
}

interface ScaleResult {
  scale: TestScale;
  score: number;
  maxScore: number;
}

function pickBand(scoring: TestScoring, score: number): { title: string; description: string } {
  const bands = scoring.bands ?? [];
  if (bands.length === 0) {
    return { title: '', description: '' };
  }
  const sorted = [...bands].sort((a, b) => a.min - b.min);
  const hit = sorted.find((b) => score >= b.min && score <= b.max);
  if (hit) return { title: hit.title, description: hit.description };
  if (score < sorted[0].min) return { title: sorted[0].title, description: sorted[0].description };
  const last = sorted[sorted.length - 1];
  return { title: last.title, description: last.description };
}

function optionValue(questions: TestQuestion[], answers: number[], questionNo: number): number {
  const question = questions[questionNo - 1];
  const answer = answers[questionNo - 1];
  if (!question || answer === undefined) return 0;
  return question.options[answer]?.score ?? 0;
}

function calculateScale(
  scale: TestScale,
  questions: TestQuestion[],
  answers: number[],
): ScaleResult {
  const plusItems = scale.plusItems ?? [];
  const minusItems = scale.minusItems ?? [];

  // Likert томъёо: base + нэмэх асуултуудын утга - хасах асуултуудын утга.
  if (plusItems.length > 0 || minusItems.length > 0 || scale.base !== undefined) {
    let score = scale.base ?? 0;
    for (const qNo of plusItems) score += optionValue(questions, answers, qNo);
    for (const qNo of minusItems) score -= optionValue(questions, answers, qNo);
    return { scale, score, maxScore: scale.maxScore ?? 40 };
  }

  let counted = 0;
  for (const qNo of scale.yesItems) {
    // "Тийм" = тухайн асуултын эхний сонголт (индекс 0). Асуултын дугаар 1-ээс эхэлнэ.
    if (answers[qNo - 1] === 0) counted += 1;
  }
  for (const qNo of scale.noItems) {
    // "Үгүй" = хоёр дахь сонголт (индекс 1).
    if (answers[qNo - 1] === 1) counted += 1;
  }
  const coefficient = scale.coefficient || 1;
  return {
    scale,
    score: coefficient * counted,
    maxScore: scale.maxScore ?? coefficient * (scale.yesItems.length + scale.noItems.length),
  };
}

function percentLevel(percent: number): string {
  if (percent >= 40) return 'зонхилон илэрч байна';
  if (percent >= 30) return 'нилээд их илэрч байна';
  if (percent >= 20) return 'дунд зэрэг илэрч байна';
  return 'бага илэрч байна';
}

function rawLevel(score: number, maxScore: number): string {
  // Беловын аргачлал: хэсэг бүр 20 сэтгэмжтэй.
  if (maxScore !== 20) return '';
  if (score >= 16) return 'цэвэр илэрнэ';
  if (score >= 11) return 'шинж нь түлхүү илэрдэг';
  if (score >= 6) return 'шинж нь тун бага илэрдэг';
  return 'шинж нь бараг илэрдэггүй';
}

function dominantPercentResult(results: ScaleResult[]): ScoreResult {
  const total = results.reduce((sum, r) => sum + r.score, 0);
  const maxScore = results.reduce((sum, r) => sum + r.maxScore, 0);
  if (total <= 0) {
    return {
      score: 0,
      maxScore,
      resultTitle: 'Давамгайлсан шинж илрээгүй',
      resultDescription:
        'Та ямар ч сэтгэмжид «Тийм» гэж хариулаагүй тул темпераментийн харьцааг тооцоолох боломжгүй байна. Тестийг дахин өгөхдөө өөрт тань бага зэрэг тохирч байгаа шинжүүдийг ч тэмдэглээрэй.',
    };
  }

  const ranked = [...results].sort((a, b) => b.score - a.score);
  const highest = ranked[0].score;
  const leaders = ranked.filter((r) => r.score === highest);
  const leaderNames = leaders.map((r) => r.scale.name).join(' + ');
  const title =
    leaders.length > 1
      ? `${leaderNames} хосолсон хэв шинж`
      : `${leaderNames} давамгайлсан хэв шинж`;

  const lines = results.map((r) => {
    const percent = Math.round((r.score / total) * 1000) / 10;
    const raw = rawLevel(r.score, r.maxScore);
    return `${r.scale.name}: ${r.score}/${r.maxScore} (${percent}%) — ${percentLevel(percent)}${raw ? `; ${raw}` : ''}`;
  });

  return {
    score: total,
    maxScore,
    resultTitle: title,
    resultDescription: [
      'Темперамент бүрийн эзлэх хувь (нийт «Тийм» хариултын харьцаагаар):',
      ...lines,
      '40%-иас дээш бол тухайн хэв шинж зонхилж, 30–39% бол нилээд их, 20–29% бол дунд зэрэг, 20%-иас доош бол бага илэрч байна гэж үзнэ. Энэ нь оношилгоо биш, өөрийгөө таньж мэдэхэд зориулагдсан үр дүн юм.',
    ].join('\n'),
  };
}

function profileResult(results: ScaleResult[]): ScoreResult {
  const ranked = [...results].sort((a, b) => b.score - a.score);
  const highest = ranked[0]?.score ?? 0;
  const leaders = ranked.filter((r) => r.score === highest);
  const title = leaders.map((r) => r.scale.name).join(' + ');
  const lines = results.map((r) => {
    const description = r.scale.description ? `\n${r.scale.description}` : '';
    return `${r.scale.name}: ${r.score}/${r.maxScore}${description}`;
  });
  return {
    score: highest,
    maxScore: ranked[0]?.maxScore ?? 0,
    resultTitle: title,
    resultDescription: [
      'Таван шинж тус бүрийн оноо (хамгийн өндөр нь давамгайлсан шинж):',
      ...lines,
      'Энэ нь оношилгоо биш, өөрийгөө таньж мэдэхэд зориулагдсан үр дүн юм.',
    ].join('\n\n'),
  };
}

function axisLabel(score: number, high: string, middle: string, low: string): string {
  if (score > 15) return high;
  if (score < 9) return low;
  return middle;
}

function eysenckResult(scoring: TestScoring, results: ScaleResult[]): ScoreResult {
  const byId = new Map(results.map((r) => [r.scale.id, r]));
  const extraversion = byId.get('extraversion');
  const neuroticism = byId.get('neuroticism');
  const validity = byId.get('validity');
  if (!extraversion || !neuroticism) {
    return profileResult(results);
  }

  const e = extraversion.score;
  const n = neuroticism.score;
  const extravertSide = e >= 12;
  const unstableSide = n >= 12;
  const key = extravertSide
    ? unstableSide
      ? 'choleric'
      : 'sanguine'
    : unstableSide
      ? 'melancholic'
      : 'phlegmatic';
  const names: Record<string, string> = {
    choleric: 'Холерик',
    sanguine: 'Сангвиник',
    phlegmatic: 'Флегматик',
    melancholic: 'Меланхолик',
  };
  const mixed = (e >= 9 && e <= 15) || (n >= 9 && n <= 15);
  const title = mixed ? `${names[key]} хандлагатай хосолсон хэв шинж` : names[key];

  const lines = [
    `Экстраверт–интроверт: ${e}/24 — ${axisLabel(e, 'экстраверт хэв шинж зонхилсон', 'экстраверт, интроверт шинж хосолсон', 'интроверт хэв шинж')}.`,
    `Тэнцвэртэй–тэнцвэргүй: ${n}/24 — ${axisLabel(n, 'сэтгэцийн үйл ажиллагаа тэнцвэргүй талдаа', 'тэнцвэртэй, тэнцвэргүй шинж хосолсон', 'сэтгэцийн үйл ажиллагаа тэнцвэртэй')}.`,
  ];
  if (validity) {
    lines.push(
      validity.score > 5
        ? `Магадлан шалгах оноо: ${validity.score}/9. 5-аас дээш тул хариултын найдварт чанар хангалтгүй байж болзошгүй; өөрийгөө илүү бодитой үнэлж дахин өгөхийг зөвлөж байна.`
        : `Магадлан шалгах оноо: ${validity.score}/9 — хариултын найдварт чанар хангалттай.`,
    );
  }
  const description = scoring.resultDescriptions?.[key];
  if (description) lines.push(description);
  lines.push('Энэ нь оношилгоо биш, өөрийгөө таньж мэдэхэд зориулагдсан үр дүн юм.');

  return {
    score: e + n,
    maxScore: extraversion.maxScore + neuroticism.maxScore,
    resultTitle: title,
    resultDescription: lines.join('\n\n'),
  };
}

export function scoreTest(
  scoring: TestScoring,
  questions: TestQuestion[],
  answers: number[],
): ScoreResult {
  if (!Array.isArray(answers) || answers.length !== questions.length) {
    throw new Error(`Хариултын тоо асуултын тоотой таарахгүй байна (асуулт: ${questions.length})`);
  }
  for (let i = 0; i < answers.length; i++) {
    const idx = answers[i];
    const options = questions[i]?.options ?? [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      throw new Error(`${i + 1}-р асуултын хариулт буруу байна`);
    }
  }

  if (scoring.mode === 'scales') {
    const results = (scoring.scales ?? []).map((scale) => calculateScale(scale, questions, answers));
    if (scoring.resultKind === 'dominant_percent') return dominantPercentResult(results);
    if (scoring.resultKind === 'profile') return profileResult(results);
    if (scoring.resultKind === 'eysenck') return eysenckResult(scoring, results);

    const score = results.reduce((sum, r) => sum + r.score, 0);
    const maxScore = results.reduce((sum, r) => sum + r.maxScore, 0);
    const scaleLines = results.map((r) => `${r.scale.name}: ${r.score} оноо`);
    const bands = scoring.bands ?? [];
    if (bands.length === 0) {
      return {
        score,
        maxScore,
        resultTitle: 'Үр дүн',
        resultDescription: `Нийт оноо: ${score} / ${maxScore}.\n${scaleLines.join('\n')}`,
      };
    }
    const band = pickBand(scoring, score);
    return {
      score,
      maxScore,
      resultTitle: band.title,
      resultDescription: `${band.description}\n${scaleLines.join('\n')}`,
    };
  }

  let score = 0;
  let maxScore = 0;
  for (let i = 0; i < questions.length; i++) {
    const options = questions[i].options;
    score += options[answers[i]].score;
    maxScore += Math.max(...options.map((o) => o.score));
  }

  const bands = scoring.bands ?? [];
  if (bands.length === 0) {
    return {
      score,
      maxScore,
      resultTitle: 'Үр дүн',
      resultDescription: `Нийт оноо: ${score} / ${maxScore}.`,
    };
  }

  const band = pickBand(scoring, score);
  return { score, maxScore, resultTitle: band.title, resultDescription: band.description };
}
