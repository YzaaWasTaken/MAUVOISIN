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
  ],

  advancedCalculus: [
    {
      q: "Evaluate the Gaussian integral\n  I = ∫_0^∞ e^(-x^2) dx.",
      steps: [
        "Square the integral: I^2 = ∫_0^∞ ∫_0^∞ e^(-(x^2+y^2)) dx dy over the first quadrant.",
        "Switch to polar coordinates: x^2 + y^2 = r^2 and dx dy = r dr dθ.",
        "The region becomes 0 <= r < ∞ and 0 <= θ <= π/2.",
        "I^2 = (∫_0^{π/2} dθ)(∫_0^∞ e^(-r^2) r dr) = (π/2)(1/2) = π/4.",
        "Therefore I = sqrt(π)/2."
      ]
    },
    {
      q: "Find the Fourier series of f(x) = x on the interval (-π, π),\nextended periodically with period 2π.",
      steps: [
        "Since f is odd, all cosine coefficients a_n vanish and a_0 = 0.",
        "Compute b_n = (1/π) ∫_{-π}^{π} x sin(nx) dx = (2/π) ∫_0^π x sin(nx) dx.",
        "Integrating by parts gives ∫_0^π x sin(nx) dx = -π (-1)^n / n.",
        "Hence b_n = 2 (-1)^(n+1) / n.",
        "So f(x) = 2 ∑_{n>=1} (-1)^(n+1) sin(nx) / n for -π < x < π."
      ]
    },
    {
      q: "Use Stokes' theorem to evaluate ∮_C F · dr where\nF = (-y, x, z) and C is the unit circle x^2 + y^2 = 1\nin the plane z = 0, oriented counterclockwise from above.",
      steps: [
        "Compute curl F = (0, 0, ∂Q/∂x - ∂P/∂y) = (0, 0, 2).",
        "By Stokes' theorem the circulation equals ∬_S curl F · n dS.",
        "Take S as the unit disk in z = 0 with upward normal n = (0,0,1).",
        "The integrand is curl F · n = 2 over a disk of area π.",
        "Therefore the value of the line integral is 2π."
      ]
    }
  ],

  linearAlgebraAdvanced: [
    {
      q: "Use the Cayley-Hamilton theorem to compute A^3 for\nA = [[1, 2], [0, 3]] without direct matrix multiplication.",
      steps: [
        "The characteristic polynomial is det(λI - A) = (λ-1)(λ-3) = λ^2 - 4λ + 3.",
        "Cayley-Hamilton gives A^2 - 4A + 3I = 0, so A^2 = 4A - 3I.",
        "Multiply by A: A^3 = 4A^2 - 3A = 4(4A - 3I) - 3A = 13A - 12I.",
        "Substitute A: 13[[1,2],[0,3]] - 12[[1,0],[0,1]].",
        "Hence A^3 = [[1, 26], [0, 27]]."
      ]
    },
    {
      q: "A real symmetric 3 x 3 matrix A has eigenvalues 1, 2, 3.\nFind tr(A^2) and det(A), and explain why A is diagonalizable.",
      steps: [
        "The eigenvalues of A^2 are 1^2, 2^2, 3^2, that is 1, 4, 9.",
        "tr(A^2) is the sum of those eigenvalues, so tr(A^2) = 14.",
        "det(A) is the product of the eigenvalues, so det(A) = 6.",
        "By the spectral theorem every real symmetric matrix is orthogonally diagonalizable.",
        "Equivalently A = Q D Q^T with Q orthogonal and D = diag(1,2,3)."
      ]
    },
    {
      q: "Find the singular values of the 3 x 2 matrix\nA = [[3, 0], [0, 4], [0, 0]].",
      steps: [
        "Singular values are the square roots of the eigenvalues of A^T A.",
        "Here A^T A = diag(9, 16).",
        "Its eigenvalues are 9 and 16.",
        "Taking square roots gives 3 and 4.",
        "In decreasing order the singular values are σ1 = 4 and σ2 = 3."
      ]
    }
  ],

  realAnalysis: [
    {
      q: "Determine for which real p the series ∑_{n=1}^∞ 1/n^p\nconverges, and justify the boundary case p = 1.",
      steps: [
        "For p <= 0 the terms do not tend to zero, so the series diverges.",
        "For p > 0 apply the integral test to f(x) = x^(-p).",
        "The integral ∫_1^∞ x^(-p) dx converges exactly when p > 1.",
        "At p = 1 the integral gives ln x, which diverges; this is the harmonic series.",
        "Therefore the series converges if and only if p > 1."
      ]
    },
    {
      q: "Show that f(x) = x^2 is uniformly continuous on [0, 1]\nbut not uniformly continuous on the whole real line.",
      steps: [
        "On [0,1] we have |x^2 - y^2| = |x+y||x-y| <= 2|x-y|.",
        "Given ε > 0 choose δ = ε/2; then |x-y| < δ implies |f(x)-f(y)| < ε.",
        "A continuous function on a compact interval is uniformly continuous, confirming part one.",
        "On R take x_n = n and y_n = n + 1/n, so |x_n - y_n| = 1/n tends to 0.",
        "But |f(x_n) - f(y_n)| = 2 + 1/n^2 does not tend to 0, so uniform continuity fails."
      ]
    },
    {
      q: "Compute lim_{n→∞} (1 + 1/n)^n using the derivative of\nthe natural logarithm at 1.",
      steps: [
        "Let L = lim (1 + 1/n)^n and take logarithms.",
        "ln L = lim n ln(1 + 1/n) = lim ln(1 + 1/n) / (1/n).",
        "Set h = 1/n; the limit becomes lim_{h→0} ln(1+h)/h.",
        "That limit is the derivative of ln(1+t) at t = 0, which equals 1.",
        "Hence ln L = 1 and L = e."
      ]
    }
  ],

  abstractAlgebra: [
    {
      q: "State Lagrange's theorem and use it to prove that every\ngroup of prime order p is cyclic.",
      steps: [
        "Lagrange: for a finite group G and subgroup H, the order |H| divides |G|.",
        "Let |G| = p be prime and take any non-identity element g.",
        "The order of the cyclic subgroup generated by g divides p.",
        "Since g is not the identity, that order is greater than 1, hence equals p.",
        "So the subgroup is all of G and G is cyclic; any non-identity g generates it."
      ]
    },
    {
      q: "List all ideals of the ring Z/12Z and explain why the\nlist is complete.",
      steps: [
        "Z/12Z is a principal ideal ring; every ideal is generated by a divisor of 12.",
        "The divisors of 12 are 1, 2, 3, 4, 6 and 12.",
        "The ideal generated by d contains 12/d elements.",
        "The ideals are (1), (2), (3), (4), (6) and (0) = (12).",
        "Their sizes are 12, 6, 4, 3, 2 and 1; no other ideals exist."
      ]
    }
  ],

  differentialEquations: [
    {
      q: "Solve the initial value problem\ny'' - 3y' + 2y = 0,  y(0) = 1,  y'(0) = 0.",
      steps: [
        "The characteristic equation is r^2 - 3r + 2 = (r-1)(r-2) = 0.",
        "The general solution is y = C1 e^x + C2 e^(2x).",
        "The conditions give C1 + C2 = 1 and C1 + 2C2 = 0.",
        "Solving yields C2 = -1 and C1 = 2.",
        "Therefore y = 2e^x - e^(2x)."
      ]
    },
    {
      q: "Use the Laplace transform to solve\ny' + y = 1 with y(0) = 0.",
      steps: [
        "Let Y(s) = L{y}; transforming gives sY - y(0) + Y = 1/s.",
        "With y(0) = 0 this becomes (s+1)Y = 1/s.",
        "So Y = 1/(s(s+1)) = 1/s - 1/(s+1) by partial fractions.",
        "Inverting term by term gives y = 1 - e^(-t).",
        "Check: y(0) = 0 and y' + y = e^(-t) + 1 - e^(-t) = 1."
      ]
    }
  ],

  numberTheory: [
    {
      q: "State Fermat's little theorem and use it to compute\n3^100 mod 7.",
      steps: [
        "Fermat: if p is prime and p does not divide a, then a^(p-1) ≡ 1 (mod p).",
        "Here p = 7 and a = 3, so 3^6 ≡ 1 (mod 7).",
        "Write 100 = 6*16 + 4.",
        "Then 3^100 ≡ (3^6)^16 * 3^4 ≡ 3^4 (mod 7).",
        "Since 3^4 = 81 ≡ 4 (mod 7), the answer is 4."
      ]
    },
    {
      q: "Find the smallest positive integer x satisfying\nx ≡ 2 (mod 3),  x ≡ 3 (mod 5),  x ≡ 2 (mod 7).",
      steps: [
        "From x ≡ 2 (mod 3) and x ≡ 2 (mod 7) we get x ≡ 2 (mod 21).",
        "Candidates below 105 are 2, 23, 44, 65 and 86.",
        "Checking modulo 5, only 23 satisfies 23 ≡ 3 (mod 5).",
        "The moduli are pairwise coprime, so the solution is unique modulo 105.",
        "Therefore the smallest positive solution is x = 23."
      ]
    }
  ],

  advancedPhysics: [
    {
      q: "Write the Euler-Lagrange equation and derive the equation\nof motion for L = (1/2) m qdot^2 - (1/2) k q^2.",
      steps: [
        "The Euler-Lagrange equation is d/dt (∂L/∂qdot) - ∂L/∂q = 0.",
        "Compute ∂L/∂qdot = m qdot.",
        "Compute ∂L/∂q = -k q.",
        "Then d/dt (m qdot) + k q = 0.",
        "So m qddot + k q = 0, the simple harmonic oscillator."
      ]
    },
    {
      q: "Starting from Maxwell's equations in vacuum, derive the\nwave equation satisfied by the electric field E.",
      steps: [
        "In vacuum: div E = 0, div B = 0, curl E = -∂B/∂t, curl B = μ0ε0 ∂E/∂t.",
        "Take the curl of Faraday's law: curl(curl E) = -∂(curl B)/∂t.",
        "Use curl(curl E) = grad(div E) - ∇²E = -∇²E because div E = 0.",
        "Substitute curl B to get -∇²E = -μ0ε0 ∂²E/∂t².",
        "Hence ∇²E - (1/c²) ∂²E/∂t² = 0 with c² = 1/(μ0ε0)."
      ]
    }
  ],

  advancedProbability: [
    {
      q: "Let X be exponential with rate λ > 0. Compute\nE[X | X > t] and name the property it illustrates.",
      steps: [
        "By the memoryless property, X - t given X > t is again Exp(λ).",
        "Therefore E[X | X > t] = t + E[Exp(λ)] = t + 1/λ.",
        "To verify, P(X > t+s | X > t) = e^(-λs) is independent of t.",
        "Integrating that conditional tail gives 1/λ for the excess.",
        "So the conditional expectation is t + 1/λ; the property is memorylessness."
      ]
    }
  ],

  convexOptimization: [
    {
      q: "State the KKT conditions and use them to minimize\nf(x,y) = x^2 + y^2 subject to x + y >= 1.",
      steps: [
        "Write the constraint as g(x,y) = 1 - x - y <= 0 with multiplier μ >= 0.",
        "Stationarity gives 2x - μ = 0 and 2y - μ = 0, so x = y = μ/2.",
        "Complementary slackness requires μ(1 - x - y) = 0.",
        "If μ = 0 then x = y = 0 violates the constraint, so μ > 0 and x + y = 1.",
        "Hence x = y = 1/2 and the minimum value is f = 1/2."
      ]
    }
  ],
  mixedHard: [
    {
      q: "Evaluate the contour integral of dz/(z^2 + 1) over the circle |z| = 2 taken counterclockwise.",
      steps: [
        "Factor the denominator: z^2 + 1 = (z - i)(z + i).",
        "Both simple poles i and -i lie inside the circle.",
        "Residue at i is 1/(2i), and at -i is -1/(2i).",
        "The residues cancel, so the integral equals 0."
      ]
    },
    {
      q: "Prove that a simple graph on n vertices with more than (n-1)(n-2)/2 edges must be connected.",
      steps: [
        "Suppose the graph is disconnected with components of sizes k and n-k.",
        "The maximum number of edges is C(k,2) + C(n-k,2).",
        "This sum is largest when one component has a single vertex, giving C(n-1,2).",
        "Since C(n-1,2) = (n-1)(n-2)/2, the hypothesis is contradicted."
      ]
    },
    {
      q: "State the order of convergence of Newton's method at a simple root and justify it.",
      steps: [
        "Let e_n = x_n - r with f(r) = 0 and f'(r) != 0.",
        "Taylor expansion gives 0 = f(r) = f(x_n) - e_n f'(x_n) + O(e_n^2).",
        "Substituting into x_{n+1} = x_n - f(x_n)/f'(x_n) yields e_{n+1} = O(e_n^2).",
        "Hence convergence is quadratic in a neighbourhood of a simple root."
      ]
    },
    {
      q: "Prove that the continuous image of a compact topological space is compact.",
      steps: [
        "Let f: X -> Y be continuous and X compact, and take an open cover {U_a} of f(X).",
        "Each preimage f^{-1}(U_a) is open in X by continuity.",
        "These preimages cover X, so finitely many of them cover X.",
        "The corresponding finite subcollection of {U_a} covers f(X)."
      ]
    },
    {
      q: "State the Hahn-Banach extension theorem for a bounded linear functional on a normed space.",
      steps: [
        "Let p be a sublinear functional on a real vector space V.",
        "If f is linear on a subspace M with f(x) <= p(x) on M,",
        "then f extends to a linear F on V with F(x) <= p(x) for all x.",
        "Taking p(x) = ||f|| ||x|| preserves the norm of the extension."
      ]
    },
    {
      q: "Find the maximum likelihood estimator of lambda for an exponential sample X_1,...,X_n.",
      steps: [
        "The joint density is lambda^n exp(-lambda * sum X_i) for lambda > 0.",
        "The log-likelihood is n log lambda - lambda * sum X_i.",
        "Differentiating gives n/lambda - sum X_i = 0.",
        "Hence lambda_hat = n / sum X_i = 1 / Xbar."
      ]
    },
    {
      q: "Derive the formula for the number of derangements of n distinct objects.",
      steps: [
        "Let A_i be the events that element i stays in its original position.",
        "By inclusion-exclusion, D_n = n! - C(n,1)(n-1)! + C(n,2)(n-2)! - ...",
        "Therefore D_n = n! * sum_{k=0}^{n} (-1)^k / k!.",
        "This is the nearest integer to n!/e."
      ]
    },
    {
      q: "Compute the Gaussian curvature of the unit sphere with the standard metric.",
      steps: [
        "Parametrize by (theta, phi) with theta in (0, pi).",
        "The first fundamental form is ds^2 = dtheta^2 + sin^2(theta) dphi^2.",
        "With E = 1, F = 0, G = sin^2(theta), the Brioschi formula gives K = 1.",
        "More geometrically, both principal curvatures equal 1, so K = 1."
      ]
    },
    {
      q: "Solve the heat equation u_t = k u_xx on 0 < x < L with u(0,t) = u(L,t) = 0.",
      steps: [
        "Separate variables with u(x,t) = X(x)T(t) to get X''/X = T'/(kT) = -lambda.",
        "The boundary conditions force X(0) = X(L) = 0, so lambda_m = (m*pi/L)^2.",
        "Thus X_m(x) = sin(m*pi*x/L) and T_m(t) = exp(-k*lambda_m*t).",
        "The solution is the series sum_m b_m sin(m*pi*x/L) exp(-k*lambda_m*t)."
      ]
    },
    {
      q: "Prove that there are infinitely many primes congruent to 3 modulo 4.",
      steps: [
        "Suppose p_1,...,p_m are all such primes and let N = 4 p_1...p_m - 1.",
        "Then N is congruent to 3 modulo 4 and is not divisible by any p_i.",
        "Every odd prime divisor of N is 1 or 3 modulo 4.",
        "If all were 1 modulo 4 then N would be 1 modulo 4, so some divisor is 3 modulo 4, a contradiction."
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
