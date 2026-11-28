/* ============================================================
   Idle-cursor question bank + source-code snippet windows
   ------------------------------------------------------------
   Edit the arrays below directly; save and refresh to apply.
   - GHOST_QUESTIONS: each entry is { q: question, steps: [lines] }.
     All questions and solutions are in English.
   - GHOST_CODE_SNIPPETS: shown during roaming (40% chance).
     Each entry is { file: name, code: multi-line text }.
   ============================================================ */
window.GHOST_QUESTIONS = {

  calculus: [
    {
      q: "Use Green's theorem to evaluate the line integral over C:\n  ∮ (3y dx + 2x dy)\nwhere C is the positively oriented boundary of the region\n  0 <= x <= π,  0 <= y <= sin x.",
      steps: [
        "Let M = 3y and N = 2x.",
        "dN/dx - dM/dy = 2 - 3 = -1.",
        "By Green's theorem the integral equals the double integral of -1 over R.",
        "That is minus the area of R, and Area = ∫_0^π sin x dx = 2.",
        "Therefore the value of the line integral is -2."
      ]
    },
    {
      q: "Find the volume of the region enclosed by the plane z = 4\nand the paraboloid z = (2x - y)^2 + (x + y - 1)^2.\nHint: use the change of variables u = 2x - y, v = x + y - 1.",
      steps: [
        "Set u = 2x - y and v = x + y - 1, so the surface is z = u^2 + v^2.",
        "Solve back: x = (u + v + 1)/3 and y = (-u + 2v + 2)/3.",
        "The Jacobian |d(x,y)/d(u,v)| = 1/3.",
        "The region in uv-space is the disk u^2 + v^2 <= 4.",
        "V = (1/3) ∫_0^{2π} ∫_0^2 (4 - r^2) r dr dθ = (1/3)(2π)(8 - 4) = 8π/3."
      ]
    },
    {
      q: "Let S be the closed surface formed by the hemisphere\nz = sqrt(a^2 - x^2 - y^2), z >= 0, together with its base disk\nx^2 + y^2 <= a^2 in the xy-plane. Let n be the outward unit normal\nand F = (x^3, y^3, z^3). Compute the flux ∬_S F · n dS.",
      steps: [
        "By the divergence theorem the flux equals the triple integral of div F over the half-ball.",
        "div F = 3x^2 + 3y^2 + 3z^2 = 3r^2.",
        "Use spherical coordinates: 0 <= r <= a, 0 <= φ <= π/2, 0 <= θ <= 2π.",
        "Flux = ∫ 3r^2 * r^2 sin φ dr dφ dθ = 3 * (a^5/5) * 1 * 2π.",
        "Therefore the flux is 6π a^5 / 5."
      ]
    },
    {
      q: "Evaluate the line integral\n  ∫_C 2xy dx + (x^2 + y^2) dy\nwhere C is the circular arc r(t) = (cos t, sin t), 0 <= t <= π/2.",
      steps: [
        "On C we have x = cos t, y = sin t, dx = -sin t dt, dy = cos t dt.",
        "Also x^2 + y^2 = 1 on the unit circle.",
        "The integrand becomes (cos t - 2 cos t sin^2 t) dt.",
        "An antiderivative is sin t - (2/3) sin^3 t.",
        "Evaluate from 0 to π/2 to get 1 - 2/3 = 1/3."
      ]
    }
  ],

  linearAlgebra: [
    {
      q: "A 2 x 2 matrix A satisfies tr(A^2) = 5 and tr(A) = 3.\nFind det(A).",
      steps: [
        "Let λ1 and λ2 be the eigenvalues of A.",
        "The trace gives λ1 + λ2 = 3.",
        "The trace of A^2 gives λ1^2 + λ2^2 = 5.",
        "Hence 2 λ1 λ2 = (λ1 + λ2)^2 - (λ1^2 + λ2^2) = 9 - 5 = 4.",
        "Since det(A) = λ1 λ2, the determinant is 2."
      ]
    },
    {
      q: "Find the determinant of the 5 x 5 matrix A whose diagonal\nentries are all 6 and whose off-diagonal entries are all 2.",
      steps: [
        "Write A = 4I + 2J, where J is the 5 x 5 all-ones matrix.",
        "The eigenvalues of J are 5 once and 0 with multiplicity 4.",
        "Therefore A has eigenvalues 4 + 2*5 = 14 and 4 with multiplicity 4.",
        "The determinant is the product of the eigenvalues.",
        "det(A) = 14 * 4^4 = 3584."
      ]
    },
    {
      q: "Find all eigenvalues of the 4 x 4 matrix whose diagonal\nentries are 3 and whose off-diagonal entries are 9.",
      steps: [
        "Express the matrix as A = -6I + 9J, with J the all-ones matrix.",
        "For the 4 x 4 all-ones matrix, the eigenvalues are 4 and 0 (multiplicity 3).",
        "Thus the eigenvalues of A are -6 + 9*4 = 30, and -6 with multiplicity 3.",
        "Check: the trace is 30 + 3*(-6) = 12 = 4*3.",
        "The eigenvalues are 30 and -6 (multiplicity 3)."
      ]
    },
    {
      q: "An n x n matrix M has entries m_ij = a_i a_j for i != j,\nand m_ii = a_i^2 + k. Prove that det(M) is divisible by k^(n-1)\nand find the remaining factor.",
      steps: [
        "Observe that M = kI + a a^T, where a = (a_1, ..., a_n)^T.",
        "Every vector orthogonal to a is an eigenvector with eigenvalue k.",
        "This gives k as an eigenvalue of multiplicity at least n - 1.",
        "The vector a itself gives eigenvalue k + sum(a_i^2).",
        "Hence det(M) = k^(n-1) * (k + sum(a_i^2))."
      ]
    },
    {
      q: "Let A be a real 4 x 4 skew-symmetric matrix, so A^T = -A.\nProve that det(A) >= 0.",
      steps: [
        "The eigenvalues of a real skew-symmetric matrix are purely imaginary.",
        "Moreover they occur in conjugate pairs: ± i λ1 and ± i λ2 with λ1, λ2 real.",
        "The determinant is the product of all eigenvalues.",
        "That product is (i λ1)(-i λ1)(i λ2)(-i λ2) = λ1^2 λ2^2.",
        "Since each factor is a square, det(A) >= 0."
      ]
    }
  ],

  probability: [
    {
      q: "In a group of 23 people, what is the probability that at least\ntwo share a birthday? Assume 365 equally likely birthdays and\nignore leap years.",
      steps: [
        "Compute the complement: all 23 birthdays are distinct.",
        "P(distinct) = (365/365)(364/365)...(343/365).",
        "So P(at least one shared birthday) = 1 - P(distinct).",
        "Numerically P(distinct) is about 0.4927.",
        "Therefore the probability is about 0.5073."
      ]
    },
    {
      q: "A rare disease affects 1 in 1000 people. A test has 99%\nsensitivity and a 5% false-positive rate. If a randomly chosen\nperson tests positive, what is the probability they are infected?",
      steps: [
        "Let D be the event of being diseased, and + a positive test.",
        "P(D) = 0.001, P(+|D) = 0.99, P(+|not D) = 0.05.",
        "By Bayes' rule P(D|+) = P(+|D)P(D) / [P(+|D)P(D) + P(+|not D)P(not D)].",
        "The numerator is 0.00099 and the denominator is 0.00099 + 0.04995 = 0.05094.",
        "So P(D|+) ≈ 0.0194, about 1.9 percent."
      ]
    },
    {
      q: "Calls arrive at a help desk according to a Poisson process\nwith rate 3 calls per hour. What is the probability of exactly\n5 calls in a two-hour period?",
      steps: [
        "For a two-hour window the Poisson mean is λ = 3 * 2 = 6.",
        "The Poisson mass function is P(X = k) = e^(-λ) λ^k / k!.",
        "Substitute k = 5 and λ = 6.",
        "P(X = 5) = e^(-6) * 6^5 / 5! = e^(-6) * 7776 / 120.",
        "Numerically this is about 0.1606."
      ]
    }
  ],

  optimization: [
    {
      q: "Maximize the objective 3x + 2y subject to\nx + y <= 4,  x <= 2,  y <= 3,  x >= 0,  y >= 0.\nFind the optimal solution and the maximum value.",
      steps: [
        "The feasible region is a polygon; an optimum occurs at a vertex.",
        "The vertices are (0,0), (2,0), (2,2), (1,3) and (0,3).",
        "Evaluate the objective: 0, 6, 10, 9 and 6 respectively.",
        "The largest value is 10, attained at (2,2).",
        "Hence the maximum value is 10."
      ]
    },
    {
      q: "Write the 0/1 knapsack dynamic-programming recurrence for\nitem weights w_i, values v_i and capacity W. Then state its time\ncomplexity and explain why the recurrence is correct.",
      steps: [
        "Let dp[i][w] be the best value using the first i items with capacity w.",
        "The recurrence is dp[i][w] = max(dp[i-1][w], dp[i-1][w-w_i] + v_i).",
        "The first term skips item i; the second takes it if w_i <= w.",
        "The base case is dp[0][w] = 0 for every w.",
        "There are nW states and constant work per state, so the time is O(nW)."
      ]
    },
    {
      q: "Compare Dijkstra's algorithm implemented with a simple array\nscan against an implementation with a binary heap. Give the time\ncomplexities and explain where the improvement comes from.",
      steps: [
        "With an array scan each of the V extract-min operations costs O(V).",
        "Relaxing all edges still costs O(E) in total.",
        "The array version therefore takes O(V^2 + E), usually written O(V^2).",
        "With a binary heap, extract-min and decrease-key cost O(log V).",
        "The heap version takes O((V + E) log V), better when the graph is sparse."
      ]
    }
  ],

  physics: [
    {
      q: "Derive the period of a simple pendulum of length L oscillating\nwith small amplitude in a gravitational field g. Start from the\ntangential equation of motion and linearize it.",
      steps: [
        "The tangential force is -mg sin θ, so m L θ'' = -mg sin θ.",
        "Thus θ'' + (g/L) sin θ = 0.",
        "For small angles sin θ ≈ θ, giving θ'' + (g/L) θ = 0.",
        "This is simple harmonic motion with angular frequency ω = sqrt(g/L).",
        "Hence the period is T = 2π / ω = 2π sqrt(L/g)."
      ]
    },
    {
      q: "An ideal gas expands isothermally and reversibly from volume\nV1 to V2 at temperature T. Derive the work done by the gas and\nevaluate it for n moles.",
      steps: [
        "For an ideal gas pV = nRT, so p = nRT / V at fixed T.",
        "The work done by the gas is W = ∫ p dV from V1 to V2.",
        "Substitute the pressure: W = ∫ (nRT / V) dV.",
        "Integrating gives W = nRT ln(V2 / V1).",
        "For V2 > V1 the work is positive, as expected for expansion."
      ]
    }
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
