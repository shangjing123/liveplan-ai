(function () {
  const fieldMap = {
    investOverview: {
      label: "投放管理 overall",
      fields: [
        {
          key: "overallCost",
          label: "综合成本",
          selector: ".card.stat_cost_for_overall_roi2 .oc-promotion-metric-card-number",
        },
        {
          key: "overallRoi",
          label: "综合ROI",
          selector: ".card.total_prepay_and_pay_settle_overall_roi2_1h .oc-promotion-metric-card-number",
        },
        {
          key: "dealAmount",
          label: "净成交金额",
          selector: ".card.total_order_settle_amount_for_roi2_1h .oc-promotion-metric-card-number",
        },
        {
          key: "baseSpend",
          label: "基础消耗",
          extractMethod: "tableRow",
          columnIndex: 7,
          matchText: "基础",
        },
        {
          key: "hourCost",
          label: "小时消耗",
          extractMethod: "metricList",
          matchText: "综合成本",
        },
        {
          key: "hourRoi",
          label: "小时ROI",
          extractMethod: "metricList",
          matchText: "综合ROI",
        },
      ],
    },
    liveScreen: {
      label: "乘方直播大屏",
      fields: [
        {
          key: "overallRoi",
          label: "综合ROI",
          selector: "",
          matchText: "综合ROI",
          cardSelector: ".fixed-item.card-item",
        },
        {
          key: "flowSpeed",
          label: "5分钟流速",
          selector: "",
          canvasRendered: true,
          note: "Canvas 渲染，无法 DOM 读取",
        },
      ],
    },
    investData: {
      label: "投放数据",
      fields: [
        { key: "hourRoi", label: "小时ROI", selector: "" },
        { key: "planSpend", label: "计划消耗", selector: "" },
        { key: "planRoi", label: "计划ROI", selector: "" },
      ],
    },
    controlTable: {
      label: "调控任务表",
      note: "不同调控类型（素材追投、一键起量、搜索抢首屏）表头顺序可能不同。",
      rowSelector: ".task-center-table .ovui-table__body-wrapper tr",
      // The selection checkbox occupies cell zero.
      fields: [
        ["name", "任务名称"],
        ["object", "素材"],
        ["status", "状态"],
        ["budget", "预算"],
        ["targetRoi", "综合ROI目标"],
        ["payRoi", "支付ROI目标"],
        ["bid", "出价"],
        ["duration", "时长"],
        ["boostMethod", "追投方式"],
        ["createTime", "创建时间"],
        ["spend", "消耗"],
        ["dealAmount", "成交金额"],
        ["roi", "调控ROI"],
        ["impressions", "展示"],
        ["clicks", "点击"],
      ].map(([key, label], index) => ({ key, label, columnIndex: index + 1 })),
      variants: {
        materialBoost: {
          label: "素材追投",
          fields: [],
        },
        oneClickLift: {
          label: "一键起量",
          fields: [],
        },
        searchFirstScreen: {
          label: "搜索抢首屏",
          fields: [],
        },
      },
    },
  };

  globalThis.QIANCHUAN_FIELD_MAP = fieldMap;
})();
