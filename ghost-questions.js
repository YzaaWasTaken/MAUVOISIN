/* ============================================================
   待机光标题库 + 源代码浮窗片段
   ------------------------------------------------------------
   用法：直接在下面数组里增删一行即可，保存刷新生效。
   - GHOST_QUESTIONS：数学 / 概率 / 统计 / 统筹 / 物理题，模拟输入用。
   - GHOST_CODE_SNIPPETS：漫游时 40% 概率弹出的“源代码浮窗”内容。
     每条 {file: 文件名, code: 代码文本}，代码可用反引号写多行。
   ============================================================ */
window.GHOST_QUESTIONS = {

  // 数学（公式推导 / 速算）
  math: [
    "d/dx (x^n) = n·x^(n-1)",
    "∫ x² dx = x³/3 + C",
    "lim(x→0) sin x / x = 1",
    "e^(iπ) + 1 = 0",
    "(a+b)² = a² + 2ab + b²",
    "ax²+bx+c=0 → x=(-b±√(b²-4ac))/(2a)",
    "等比数列和 S = a₁(1-qⁿ)/(1-q)",
    "C(n,k) = n!/(k!(n-k)!)",
    "∑k² = n(n+1)(2n+1)/6",
    "det(AB) = det(A)·det(B)",
    "F(x)=∫f(t)dt → F'(x)=f(x)",
    "sin²θ + cos²θ = 1",
    "log_a(b)·log_b(a) = 1",
    "泰勒展开 e^x = 1+x+x²/2!+...",
    "求导 f(x)=x·ln x → f'=ln x+1"
  ],

  // 概率
  probability: [
    "P(A∪B)=P(A)+P(B)-P(A∩B)",
    "抛硬币 3 次恰有 2 次正面 = 3/8",
    "贝叶斯 P(A|B)=P(B|A)P(A)/P(B)",
    "E[X+Y]=E[X]+E[Y]（无需独立）",
    "Var(X)=E[X²]-[E[X]]²",
    "泊松 P(X=k)=λᵏe⁻λ/k!",
    "两颗骰子点数和为 7 的概率 = 1/6",
    "生日悖论：23 人中同生日 ≈ 50.7%",
    "独立事件 P(A∩B)=P(A)·P(B)",
    "全概率公式 P(B)=ΣP(Aᵢ)P(B|Aᵢ)"
  ],

  // 统计
  statistics: [
    "样本方差 s²=Σ(xᵢ-x̄)²/(n-1)",
    "标准差 σ=√Var(X)",
    "Cov(X,Y)=E[XY]-E[X]E[Y]",
    "相关系数 ρ=Cov(X,Y)/(σₓσᵧ)",
    "最小二乘 β̂=(XᵀX)⁻¹Xᵀy",
    "大数定律：样本均值 → 期望",
    "中心极限定理：均值近似正态",
    "正态 68–95–99.7 法则",
    "中位数：排序后位于中间的数",
    "Z=(x-μ)/σ"
  ],

  // 统筹 / 运筹
  optimization: [
    "Dijkstra 最短路 O(V²)",
    "背包 dp[i][w]=max(dp[i-1][w], dp[i-1][w-wᵢ]+vᵢ)",
    "关键路径 = 网络图中最长路径",
    "线性规划：目标函数 + 约束 + 非负",
    "最多活动：按最早结束时间贪心",
    "Little 法则 L=λW",
    "欧拉回路：奇度点数为 0 或 2",
    "二分图最大匹配：增广路算法",
    "运输问题：最小总运费",
    "比较排序下界 Ω(n log n)"
  ],

  // 物理
  physics: [
    "F = ma",
    "v² = v₀² + 2as",
    "E = mc²",
    "冲量 Δp = F·Δt",
    "功 W = F·s·cosθ",
    "动能 KE=½mv²，势能 PE=mgh",
    "欧姆定律 V=IR，功率 P=VI",
    "单摆周期 T=2π√(L/g)",
    "波速 c=λf",
    "折射定律 n₁sinθ₁=n₂sinθ₂",
    "万有引力 F=Gm₁m₂/r²",
    "理想气体 pV=nRT"
  ]
};

window.GHOST_CODE_SNIPPETS = [
  {
    file: "utils.js",
    code: `function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}`
  },
  {
    file: "focus.js",
    code: `function focusZoomAt(factor) {
  if (!f.el || !f.zoomable) return;
  f.scale = Math.max(1,
    Math.min(f.maxScale, f.scale * factor));
  applyFocusView(true);
}`
  },
  {
    file: "style.css",
    code: `@media (pointer: coarse) {
  .cursor, .cursor-info {
    display: none !important;
  }
}`
  },
  {
    file: "dp.js",
    code: `for (let i = 1; i <= n; i++) {
  for (let w = 0; w <= W; w++) {
    dp[i][w] = Math.max(dp[i-1][w],
      dp[i-1][w-cost[i]] + value[i]);
  }
}`
  },
  {
    file: "query.sql",
    code: `SELECT u.name, COUNT(*) AS n
FROM orders o
JOIN users u ON u.id = o.user_id
GROUP BY u.name
HAVING COUNT(*) > 3;`
  },
  {
    file: "app.py",
    code: `@app.route('/api/items', methods=['GET'])
def items():
    return jsonify(items=load_all())`
  },
  {
    file: "terminal",
    code: `$ git add data.json
$ git commit -m "update content"
$ git push origin main
remote: success`
  },
  {
    file: "math.js",
    code: `const det = (a, b) => a[0]*b[1] - a[1]*b[0];
const hypot = (x, y) => Math.sqrt(x*x + y*y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));`
  }
];
