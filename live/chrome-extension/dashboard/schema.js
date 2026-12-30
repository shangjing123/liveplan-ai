const INSPECTION_RECORDS_KEY = "inspection_records";

const inspectionRecordSchema = {
  id: "", // 记录ID
  inspectedAt: "", // 巡检时间
  metrics: {
    overallCost: null, // 综合成本
    baseSpend: null, // 基础消耗
    hourRoi: null, // 小时ROI
    overallRoi: null, // 综合ROI
    flowSpeed: null, // 5分钟流速
    boostTasks: 0, // 追投任务数
  },
  derived: {
    boostShare: null, // 追投占比
    baseShare: null, // 基础占比
  },
  ruleResult: {
    quadrantKey: "", // 四象限编码
    quadrantLabel: "", // 四象限位置
    riskFlags: [], // 风险标记
  },
  suggestedActions: [], // 建议动作列表
  userAction: {
    action: "", // 用户实际操作
    target: "", // 操作对象
    value: "", // 操作数值
    confirmedAt: "", // 确认时间
  },
  memo: "", // Memo文本
  remark: "", // 备注
};

function cleanMetrics(source, keys) {
  return Object.fromEntries(keys.map((key) => {
    const value = source[key];
    return [key, Number.isFinite(value) ? value : null];
  }));
}

function createInspectionRecord(input) {
  const now = new Date();
  const { data, quadrant } = input;
  const metrics = cleanMetrics(data, ["overallCost", "baseSpend", "hourRoi", "overallRoi", "flowSpeed"]);
  metrics.boostTasks = data.boostTasks || 0;
  return {
    ...inspectionRecordSchema,
    id: String(now.getTime()),
    inspectedAt: now.toISOString(),
    metrics,
    derived: cleanMetrics(input, ["boostShare", "baseShare"]),
    ruleResult: {
      quadrantKey: quadrant.key,
      quadrantLabel: quadrant.label,
      riskFlags: input.riskFlags || [],
    },
    suggestedActions: input.suggestedActions || [],
    userAction: { ...inspectionRecordSchema.userAction },
    memo: input.memo || "",
    remark: "",
  };
}

window.INSPECTION_RECORDS_KEY = INSPECTION_RECORDS_KEY;
window.inspectionRecordSchema = inspectionRecordSchema;
window.createInspectionRecord = createInspectionRecord;
