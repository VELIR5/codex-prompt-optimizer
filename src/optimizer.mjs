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
    prompt: '补充相关上下文、预期行为、边界情况、测试策略和实现边界。',
    promptEn:
      'Add relevant context, expected behavior, edge cases, test strategy, and implementation boundaries.',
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
};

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
  const selected = Object.hasOwn(TEMPLATES, template) ? TEMPLATES[template] : TEMPLATES.task;
  const language = options.language === 'en' ? 'en' : 'zh';
  const custom = typeof options.instruction === 'string' ? options.instruction.trim() : '';
  const instruction =
    custom || (language === 'en' ? (selected.promptEn ?? selected.prompt) : selected.prompt);
  const prefix =
    language === 'en'
      ? `You are an expert assistant. ${instruction}`
      : `你是一名专业助手。${instruction}`;
  const structure =
    language === 'en'
      ? '\n\nReturn a practical answer. State assumptions briefly, keep scope bounded, and ask only essential clarifying questions.\n\nUser request:\n'
      : '\n\n请给出可执行的结果，简要说明关键假设，控制范围，并只提出必要的澄清问题。\n\n用户需求：\n';
  const header = prefix + structure;
  return source.startsWith(header) ? source : header + source;
}
