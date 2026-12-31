export const TEMPLATES = {
  task: {
    label: '任务指令',
    en: 'Task instruction',
    prompt:
      '按原意完成下方请求，保留明确的限制和交付格式。区分已知事实与推测，不擅自增加范围或量化指标。',
    promptEn:
      'Follow the request and its stated constraints and output format. Distinguish facts from assumptions and avoid inventing scope or metrics.',
  },
  coding: {
    label: '代码实现',
    en: 'Code implementation',
    prompt:
      '根据现有上下文确认预期行为和实现边界。按项目惯例完成请求，检查容易出错的路径，说明验证结果和仍未知的事项。',
    promptEn:
      'Use the available context to establish expected behavior and scope. Follow project conventions, check failure paths and report what was verified and what remains unknown.',
  },
  review: {
    label: '代码审查',
    en: 'Code review',
    prompt: '优先关注正确性、回归、安全性和缺失测试，并按严重程度给出文件与行号。',
    promptEn:
      'Prioritize correctness, regressions, security, and missing tests. Report findings by severity with file and line references.',
  },
  debug: {
    label: '故障诊断',
    en: 'Debugging',
    prompt:
      '区分观察到的现象与预期行为。根据证据定位原因，列出能验证判断的最短复现步骤。仅在要求修复时修改代码。',
    promptEn:
      'Separate symptoms from expected behavior. Identify the cause from evidence and give a minimal reproduction. Change code only when asked to fix it.',
  },
  plan: {
    label: '需求规划',
    en: 'Planning',
    prompt: '把目标分解为有先后顺序的里程碑，标明依赖、风险和可验证的完成条件。只做规划。',
    promptEn:
      'Plan ordered milestones with dependencies, risks and observable completion criteria. Provide a plan only.',
  },
  writing: {
    label: '写作润色',
    en: 'Writing polish',
    prompt: '保留原意与事实，同时改善结构、清晰度、语气和读者适配。',
    promptEn: 'Preserve intent and facts while improving structure, clarity, tone, and audience fit.',
  },
  test: {
    label: '测试设计',
    en: 'Test design',
    prompt:
      '从用户能观察到的行为推导测试用例。给出前置条件、最小输入、操作和预期结果，覆盖正常、边界与失败路径。区分建议用例与实际运行结果。',
    promptEn:
      'Derive tests from observable behavior. Give preconditions, minimal input, action and expected result for normal, boundary and failure paths. Distinguish proposed tests from executed checks.',
  },
  explain: {
    label: '原理讲解',
    en: 'Explain',
    prompt:
      '先给直接结论，用一个贴近问题的例子解释关键步骤和因果关系。指出结论依赖的假设，必要时补充反例。保持原文要求的深度。',
    promptEn:
      'Lead with the answer. Use one relevant example to explain the causal steps, assumptions and any useful counterexample. Match the requested depth.',
  },
  auto: {
    label: '自动匹配',
    en: 'Auto match',
    prompt: '',
    promptEn: '',
  },
};

// Prefer an explicit scope over an incidental or negated action. A plan that
// also requests delivery must not be narrowed to the plan-only preset.
export function matchTemplate(input) {
  const line = String(input)
    .slice(0, 480)
    .split(/[\r\n]|```/u, 1)[0]
    .replace(/`[^`]*`/gu, ' ')
    .trim();
  if (/只(?:做)?(?:分析|排查|诊断)|仅(?:做)?分析|\b(?:diagnos(?:is|e)|analy[sz]e) only\b/iu.test(line))
    return 'debug';
  if (/只(?:需|要)?(?:解释|讲解)|\b(?:just|only) explain\b/iu.test(line)) return 'explain';
  if (/只做规划|只给方案|只列步骤|\bplan only\b/iu.test(line)) return 'plan';
  const actions = line
    .replace(
      /(?:不要|无需|禁止|不必|别|不需要|不做|不用)\s*(?:再|先|直接)?\s*(?:写|添加|补充|设计)?(?:单元|集成|回归)?(?:测试|开发|修改|实现|修复|重构|审查|评审|翻译|解释|规划|排查)/gu,
      ' ',
    )
    .replace(
      /\b(?:do not|don't|don’t|never|avoid|without|skip|no)\s+(?:add(?:ing)? |writ(?:e|ing) )?(?:tests?|review|fix(?:ing)?|refactor(?:ing)?|implement(?:ing)?|build(?:ing)?|rewrite|plan)\b/giu,
      ' ',
    );
  const delivery = /实现|修复|重构|开发|做一个|\b(implement|build|fix|refactor)\b/iu;
  if (/先规划|^plan\b/iu.test(actions)) return delivery.test(actions) ? 'task' : 'plan';
  for (const [key, pattern] of [
    ['writing', /润色|改写|翻译|校对|\b(rewrite|polish|translate|proofread)\b/iu],
    ['review', /代码审查|审查|评审|\breview\b/iu],
    ['explain', /讲解|解释|原理|\b(explain|how does)\b/iu],
    ['debug', /为什么|诊断|查原因|排查|定位|\b(debug|diagnose|why|troubleshoot)\b/iu],
    ['coding', delivery],
    [
      'test',
      /(?:补充|添加|写|设计)(?:单元|回归|集成)?测试|\b(?:write|add|design) (?:unit |regression )?tests?\b/iu,
    ],
  ])
    if (pattern.test(actions)) return key;
  return 'task';
}

// Only normalize line endings. Inner spacing is preserved so
// code snippets keep their indentation (Python/YAML would break otherwise).
const normalize = (value) => String(value).replace(/\r\n?/g, '\n');

/**
 * Wrap a raw request in a structured prompt.
 * @param {string} input Raw user request.
 * @param {keyof TEMPLATES} [template] Built-in template key; unknown keys fall back to `task`.
 * @param {{ language?: 'zh' | 'en', instruction?: string }} [options]
 *   `instruction` overrides the template text (used by custom templates).
 */
export function optimizePrompt(input, template = 'task', options = {}) {
  const source = normalize(input ?? '');
  if (!source.trim()) return '';
  const key = template === 'auto' ? matchTemplate(source) : template;
  const selected = Object.hasOwn(TEMPLATES, key) ? TEMPLATES[key] : TEMPLATES.task;
  const language = options.language === 'en' ? 'en' : 'zh';
  const custom = typeof options.instruction === 'string' ? options.instruction.trim() : '';
  const instruction =
    custom || (language === 'en' ? (selected.promptEn ?? selected.prompt) : selected.prompt);
  const prefix =
    language === 'en'
      ? `You are an expert assistant. ${instruction}`
      : `你是一名专业助手。${instruction}`;
  const structure = language === 'en' ? '\n\nUser request:\n' : '\n\n用户需求：\n';
  const header = prefix + structure;
  // Never stack templates when switching presets on an existing result.
  if (
    source.startsWith(header) ||
    /^(?:你是一名专业助手。[^]*?\n\n用户需求：\n|You are an expert assistant\. [^]*?\n\nUser request:\n)/u.test(
      source,
    )
  )
    return source;
  return header + source;
}
