# MATH1231/1241 Lab Test 1 — Full Question Log & Cram Curriculum

> **✅ COMPLETED — scored 19.5/20** (Fri 16 Oct 2026). Dropped half a mark by omitting an `= 0` on a span-condition answer. All 16 curriculum lessons complete.

Target: **16/20 or higher**. Every answer is entered in **Maple syntax** (no Maple available in the test).

The Lab Test draws 20 questions from a bank: **~10 calculus + ~10 algebra**, 1 or 2 marks each.
This log covers every question type in both banks plus the parameter "branches" (what changes run-to-run).

---

# PART A — CALCULUS BANK (20 questions)

There are **12 distinct question types** below. Several types are repeated with different numbers.

## Type C1 — Trig/Hyperbolic substitution choice (Q1)
> "The following integral can be evaluated using a trigonometric or hyperbolic substitution.
> ∫ dx / (a² − x²)^(3/2) … which substitutions remove the fractional power? Choose at least one circular and one hyperbolic."

**What you see:** an integrand of form `(x² − a²)`, `(a² − x²)`, or `(x² + a²)`, raised to a half-integer power.
**Branches (what varies):** the sign pattern inside the root and the constant `a` (=5 shown, changes).

**Rule to memorise (identity → substitution):**

| Form in root | Circular substitution | Hyperbolic substitution |
|---|---|---|
| `a² − x²` | `x = a·sin θ` | `x = a·tanh u` |
| `x² − a²` | `x = a·sec θ` | `x = a·cosh u` |
| `x² + a²` | `x = a·tan θ` | `x = a·sinh u` |

Why: `a² − a²sin²θ = a²cos²θ`; `a² − a²tanh²u = a² sech²u`; `a²sec²θ − a² = a²tan²θ`;
`a²cosh²u − a² = a²sinh²u`; `a²tan²θ + a² = a²sec²θ`; `a²sinh²u + a² = a²cosh²u`.

**Answer format:** tick TWO checkboxes (one circular + one hyperbolic). No Maple text needed.

---

## Type C2 — Product-to-sum trig integral (Q2)
> `∫ sin(mx)·sin(nx) dx`

**Method:** use the identity `sin A sin B = ½[cos(A−B) − cos(A+B)]`, then integrate.
**Branches:** m, n vary (e.g. 3 and 2); may also be `sin·cos` or `cos·cos`.

General results (memorise the pattern):
- `∫ sin(mx) sin(nx) dx = sin((m−n)x)/(2(m−n)) − sin((m+n)x)/(2(m+n)) + C`
- `∫ sin(mx) cos(nx) dx = −cos((m−n)x)/(2(m−n)) − cos((m+n)x)/(2(m+n)) + C`
- `∫ cos(mx) cos(nx) dx = sin((m−n)x)/(2(m−n)) + sin((m+n)x)/(2(m+n)) + C`

For m=3,n=2: `∫sin3x sin2x = sin(x)/2 − sin(5x)/10`.

**Maple answer** (the `+C` is auto-added, so type only the antiderivative):
```
sin(x)/2 - sin(5*x)/10
```
(You may also write `(1/2)*sin(x) - (1/10)*sin(5*x)`.)

---

## Type C3 — ∫ sin^m x cos^n x (coefficient extraction) (Q3, Q4)
> "∫ sin^5 x cos^6 x dx = a15 cos^15 x + a14 cos^14 x + … + a7 cos^7 x + C. Find a7…a11."

**Two sub-cases, distinguished by which power is ODD:**
- **Odd sin power (Q3):** save one `sin x`, convert the rest `sin^even → (1−cos²)^k`, substitute `u = cos x`. Result is a polynomial in **cos**, lowest power = (odd+even+1)? Just read the target: coefficients of `cos^7..cos^11`.
- **Odd cos power (Q4):** save one `cos x`, convert `cos^even → (1−sin²)^k`, substitute `u = sin x`. Result is a polynomial in **sin**.

**Method (Q3, sin^5 cos^6):**
`∫ sin^5 x cos^6 x dx = ∫ (1−cos²x)² cos^6 x · sin x dx`
Let `u = cos x`, `du = −sin x dx`:
`= −∫ (1−u²)² u^6 du = −∫ (u^6 − 2u^8 + u^10) du = −(u^7/7 − 2u^9/9 + u^11/11)`
So the coefficients of `cos^7, cos^8, cos^9, cos^10, cos^11` are:
`a7 = −1/7`, `a8 = 0`, `a9 = 2/9`, `a10 = 0`, `a11 = −1/11`.

**Branches:** the powers m,n vary; the target coefficient range (a7..a11 here) and the sign (odd-cos → expand in sin) vary. The coefficients are just the coefficients of the polynomial after expansion — always alternating with zeros in the "wrong parity" slots.

**Maple answer (enter each coefficient as a number):**
```
-1/7
0
2/9
0
-1/11
```
(For Q4, same idea but in `sin`, so `a7=1/7, a8=0, a9=−2/9, …` depending on numbers — just expand `(1−sin²)^k sin^m`.)

---

## Type C4 — Reduction formulas (Q5–Q14) — *10 questions, 5 sub-types*

All share one method: **apply the recurrence to step from the given n to the target n**, leaving it unsimplified. Maple accepts the unsimplified form.

### Sub-type C4a — ∫₀¹ xⁿ e^(−cx) dx (Q5; Q7 & Q14 use c=1)
Recurrence: `I_n = −(1/c)e^(−c) + (n/c)·I_{n−1}`, base `I_0 = (1 − e^(−c))/c`.
**Branches:** c varies (7, or 1); target n varies; sometimes you're given I_k and asked for I_j (step UP or DOWN).

For stepping UP: apply recurrence repeatedly. For stepping DOWN (given high, want lower): rearrange `I_{n−1} = (c/n)(I_n + (1/c)e^(−c))`.

**Q5 worked (c=7, want I_2):**
`I_2 = -(1/7)*exp(-7) + (2/7)*I_1`, `I_1 = -(1/7)*exp(-7) + (1/7)*I_0`, `I_0 = (1 - exp(-7))/7`.
Leave unsimplified in Maple:
```
-(1/7)*exp(-7) + (2/7)*( -(1/7)*exp(-7) + (1/7)*(1/7)*(1-exp(-7)) )
```

### Sub-type C4b — ∫₁^e (a + ln x)ⁿ dx (Q6)
Recurrence: `I_n = (a+1)ⁿ·e − aⁿ − n·I_{n−1}` (with a=21 this is `22ⁿ·e − 21ⁿ − n·I_{n−1}`; base `I_0 = e−1`).
Actually given: `∫₁^e (a+ln x)ⁿ dx = (a+1)ⁿ e − aⁿ − n ∫₁^e (a+ln x)ⁿ⁻¹ dx`. Here a=21.
Base `I_0 = ∫₁^e dx = e−1`.
Want n=2: `I_2 = 22^2·e − 21^2 − 2·I_1`, `I_1 = 22·e − 21 − 1·I_0`.
**Maple (unsimplified):**
```
22^2*exp(1) - 21^2 - 2*(22*exp(1) - 21 - (exp(1)-1))
```

### Sub-type C4c — ∫₁^e (ln x)ⁿ dx (Q8, Q13)
Recurrence: `I_n = e − n·I_{n−1}`, base `I_0 = e−1`.
Step UP: `I_6 = e − 6·I_5 = e − 6(e − 5·I_4) = …`.
Step DOWN: `I_{n−1} = (e − I_n)/n`.
**Q13 (given I_6 = −720 + 265e, want I_8):** step up twice.
`I_7 = e − 7·I_6`, `I_8 = e − 8·I_7`.
**Maple (unsimplified):**
```
exp(1) - 8*( exp(1) - 7*(-720 + 265*exp(1)) )
```

### Sub-type C4d — ∫₀¹ (1−x²)ⁿ dx (Q9, Q12)
Recurrence: `I_n = (2n/(2n+1))·I_{n−1}`, base `I_0 = 1`.
Step UP multiply by `2n/(2n+1)`; step DOWN divide.
**Q9 (given I_8 = 32768/109395, want I_6):** step down twice.
`I_6 = I_8 · (2·7+1)/(2·7) · (2·8+1)/(2·8)` … careful: to go from 8 to 6, `I_7 = I_8·(2·8+1)/(2·8)` wait — inverse. `I_n = (2n/(2n+1)) I_{n−1}` → `I_{n−1} = ((2n+1)/(2n)) I_n`.
`I_7 = (17/16)·I_8`, `I_6 = (15/14)·I_7`.
**Maple:**
```
(15/14)*(17/16)*(32768/109395)
```

### Sub-type C4e — ∫₀¹ (1−x⁴)ⁿ dx (Q10, Q11)
Recurrence: `I_n = (4n/(4n+1))·I_{n−1}`, base `I_0 = 1`.
Same as C4d but with 4 instead of 2. Step down: `I_{n−1} = ((4n+1)/(4n))·I_n`.
**Q10 (given I_6=65536/116025, want I_4):** `I_5=(25/24)·I_6`, `I_4=(21/20)·I_5`.
**Maple:**
```
(21/20)*(25/24)*(65536/116025)
```

**Q11 (given I_7=262144/480675, want I_10):** step up 3×.
`I_8=(32/33)·I_7`, `I_9=(36/37)·I_8`, `I_10=(40/41)·I_9`.
**Maple:**
```
(40/41)*(36/37)*(32/33)*(262144/480675)
```

**General Maple note for all reduction formulas:** copy the given "copy-and-paste" number exactly, then multiply/step using the recurrence. Leave unsimplified; the system accepts it.

---

## Type C5 — Normal vector to tangent plane (Q15, 2 marks)
> "Find a normal vector n to the tangent plane of z = 3x²y³ at (x,y,z)=(4,−4,−3072)."

**Method:** For surface `z = f(x,y)`, normal vector = `< f_x, f_y, −1 >` (or `⟨−f_x, −f_y, 1⟩`).
`f_x = 6xy³`, `f_y = 9x²y²`.
At (4,−4): `f_x = 6·4·(−64) = −1536`, `f_y = 9·16·16 = 2304`.
**Answer:** `< −1536, 2304, −1 >`.

**Maple vector syntax:** `< -1536, 2304, -1 >`

**Branches:** the function `z = ax^p y^q` (a, p, q vary) and the point vary. Just compute `∂z/∂x`, `∂z/∂y` at the point.

---

## Type C6 — Mixed partial derivative ∂²F/∂x∂y (Q16)
> `F = y x³ + 4x²y + 3xy² + 7x⁷y⁷ + 4 sin(y³) + 7 eˣ`, find `∂²F/∂x∂y`.

**Method:** differentiate once w.r.t. x, then once w.r.t. y (or either order; it's equal by Clairaut here).
`F_x = 3yx² + 8xy + 3y² + 49x⁶y⁷ + 0 + 7eˣ`
`F_xy = 3x² + 8x + 6y + 343x⁶y⁶`

**Maple answer:**
```
3*x^2 + 8*x + 6*y + 343*x^6*y^6
```

**Branches:** the polynomial terms vary. The method is always term-by-term partial differentiation. Watch for terms that vanish on the 2nd derivative (like `4 sin(y³)` here: `F_x` has no x in it → contributes 0).

---

## Type C7 — Chain rule, generic outer function (Q17, 2 marks)
> `F(x,y) = f(2y³ − 4x²)`, g = f′. Find ∂F/∂x and ∂F/∂y in terms of x, y, g.

**Method:** `F_x = f′(inner)·(inner)_x = g(2y³−4x²)·(−8x)`, `F_y = g(2y³−4x²)·(6y²)`.

**Maple answer:**
```
-8*x*g(2*y^3 - 4*x^2)
6*y^2*g(2*y^3 - 4*x^2)
```

**Branches:** the inner function `2y³−4x²` varies (coefficients and sign change). Always: `F_x = g(inner)·∂(inner)/∂x`, `F_y = g(inner)·∂(inner)/∂y`.

---

## Type C8 — Total differential approximation (Q18, Q20)
Two flavours:

**C8a (Q18) — maximum error:**
> measured x=−2, y=−4, error ≤ 0.05 each; ∂z/∂x=−2, ∂z/∂y=3. Max error in z?

**Method:** `|Δz| ≈ |f_x|·|Δx| + |f_y|·|Δy| = |−2|·0.05 + |3|·0.05 = 0.25`.
**Maple:** `2*0.05 + 3*0.05` (= 0.25). Use absolute values of the partials.

**C8b (Q20) — change:**
> x=1, y=−3, ∂z/∂x=4, ∂z/∂y=−3. x decreased 0.08, y decreased 0.04. Δz ≈ ?

**Method:** `Δz ≈ f_x·Δx + f_y·Δy = 4·(−0.08) + (−3)·(−0.04) = −0.32 + 0.12 = −0.2`.
(Note: "decreased" → negative change.)

**Maple:** `4*(-0.08) + (-3)*(-0.04)`

**Branches:** the values, errors, and partials change. Key: max-error uses **absolute values**; direct-change uses **signed** changes ("increased"=+, "decreased"=−).

---

## Type C9 — dz/dt via chain rule (Q19)
> `z = −x² − 4y²`, x,y functions of t. At t=2: x=−4, y=−1, dx/dt=2, dy/dt=−4. Find dz/dt.

**Method:** `dz/dt = (∂z/∂x)(dx/dt) + (∂z/∂y)(dy/dt)`.
`∂z/∂x = −2x = 8` (at x=−4), `∂z/∂y = −8y = 8` (at y=−1).
`dz/dt = 8·2 + 8·(−4) = 16 − 32 = −16`.

**Maple:** `(-2*(-4))*2 + (-8*(-1))*(-4)` or just `-16`.

**Branches:** the coefficients in z (a, b) and all the values change. Always `dz/dt = z_x·x' + z_y·y'`.

---

# PART B — ALGEBRA BANK (20 questions)

## Type A1 — True/False spanning & independence (Q1)
Multiple-select statements about sets of k vectors in R^m. **Memorise the two facts:**

1. **Spans:** you need **at least m** vectors to span R^m, and ≥m vectors *may* still fail to span. Fewer than m vectors **cannot** span R^m.
2. **Independence:** you need **at most m** vectors to be independent in R^m; >m vectors in R^m are **always** linearly dependent.

So:
- "There are infinitely many sets of 5 vectors in R⁴ that do NOT span R⁴" → **TRUE** (5≥4 but can be redundant).
- "There is a set of 8 vectors in R³ that does NOT span R³" → **TRUE** (8≥3 but can be redundant).
- "There is a set of 6 vectors in R⁵ that is linearly independent" → **FALSE** (6>5 → always dependent).
- "There is a set of 8 vectors in R⁵ that spans R⁵" → **TRUE** (8≥5, possible).
- "There is a set of 4 vectors in R⁹ that spans R⁹" → **FALSE** (4<9 → can't span).
- "There is a set of 5 vectors in R⁴ that is linearly dependent" → **TRUE** (5>4 → always dependent).

**Branches:** the counts k and m shuffle. Apply the two rules.

---

## Type A2 — Definition of span(S) (Q2, Q4)
Pick the correct definition. **The correct one is always:**
`span(S) = { x ∈ V : x = λ₁v₁ + λ₂v₂ + … + λₙvₙ for some λ₁,…,λₙ ∈ F }`.

Distractors to avoid: ones that require λ=0, that say λ ∈ V (instead of the field F), or that impose "unique" scalars (that's linear independence, not span).

**Maple answer:** none — just select the right choice.

---

## Type A3 — Definition of linear independence (Q3)
Pick the correct completion. **Correct:** "whenever λ₁v₁ + … + λₙvₙ = 0, then λ₁ = … = λₙ = 0."
(Avoid the version that says "there are scalars … =0" without the "then all λ=0" implication, and the one that says vᵢ=0.)

---

## Type A4 — Subspace test (Q5–Q10)
Given three sets A (in R³), B (in R³), C (in P₃); select which are subspaces.

**Quick tests:**
- **A:** a homogeneous linear equation `ax+by+cz = 0` → **subspace** (plane/line through origin).
  If RHS **≠ 0** (e.g. `= −7`, `= 4`, `= 8`, `= 6`) → **NOT** a subspace (doesn't contain 0).
  If there are extra restrictions like `−5<x<5` (Q9) → **NOT** a subspace (not closed under scaling).
- **B:** parametric set `(x,y,z) = λu + μv` **plus** a condition. Decide by whether it contains 0 and is closed:
  - If the extra condition is homogeneous (`= 0`) and the parametric form passes through origin → subspace.
  - If there is a constant offset `(x,y,z) = p + λu + μv` (Q10 has `(−8,−6,5) + …`) → **NOT** subspace (not through origin).
  - If condition `= 0` and no offset → **subspace**.
- **C:** set of polynomials.
  - `p(x) = x³ + ax² + bx + c` (monic, leading coeff fixed = 1) → **NOT** a subspace (sum of two monic cubics has leading coeff 2, and 0∉C).
  - `p(x) = ax³ + bx + c` (no x² term, arbitrary coeffs, includes 0) → **subspace**.
  - `p(x)=ax³+bx²+cx+d` with a condition like `p(0)=p(5)=1` → **NOT** subspace (0 doesn't satisfy, since p(0)=1).
  - `p(−4)=p(3)=0` → **subspace** (homogeneous conditions on values).

**Summary table for C:**
| C definition | Subspace? |
|---|---|
| monic `x³ + ax² + bx + c` | NO (0 not in C) |
| `ax³ + bx + c` (no x²) | YES |
| `p(0)=p(5)=1` | NO (nonzero constant) |
| `p(−4)=p(3)=0` | YES |

**Branches:** coefficients/vectors/offsets/conditions shuffle. Apply the "contains 0 + closed" test.

---

## Type A5 — Closed under addition / scalar mult (Q11–Q16)
Given subset S of R³ defined by an equation (contains 0), for each of (a) addition and (b) scalar multiplication, either answer **CLOSED** or give an integer counterexample.

**Method — decide closure:**
- **Linear homogeneous equation** (`x1 − 2x2 + 3x3 ≥ 0` is a half-space — check sign!): a **linear** equation/inequality. A **homogeneous linear** condition `a·x=0` is always closed under BOTH. A **linear inequality** `… ≥ 0` is closed under **addition** and **positive** scaling, but **not** under negative scaling (flip sign).
- **Nonlinear** conditions (product `x1·x2`, `x2²`, `x3²`, `|x|`) are typically **not** closed — produce a counterexample.

For **counterexamples**, pick small integers. Standard approach for a condition like `x3 = x1·x2` (Q12): 
- Addition: `x=(1,1,1)` (1=1·1 ✓), `y=(1,1,1)` too — but they must be "not scalar multiples". Use `x=(1,1,1)`, `y=(2,2,4)` (4=2·2 ✓); sum `(3,3,5)` but 5≠3·3 → not in S.
- Scalar: `x=(1,1,1)`, `λ=2` → `(2,2,2)`, but 2≠2·2 → not in S.

**Maple syntax for counterexamples:**
- addition: `<1,1,1>, <2,2,4>`
- scalar: `<1,1,1>, 2`

**Branches:** the defining equation changes. Learn to test with tiny integers.

---

## Type A6 — Span → augmented matrix + conditions (Q17, Q18)
Given vectors v₁,v₂,v₃ (in R³ or R⁴), find augmented matrix A (no bar), then find condition(s) on x,y,z(,t) for membership in span.

**Method:**
- Build A with the vectors as the **first 3 columns** and the symbolic vector `(x,y,z)` (or `(x,y,z,t)`) as the **last column**.
- Row-reduce to echelon form; the bottom row(s) give the consistency condition(s).
- If the vectors span everything, answer **NONE**.

**Maple matrix syntax (Q17, R³):** columns are v1=(4,3,−7), v2=(−1,−4,−8), v3=(1,2,2), and (x,y,z):
```
<<4,-3,-7>|<-1,-4,-8>|<1,2,2>|<x,y,z>>
```
Wait — enter as **rows** or **columns**? The augmented matrix is `[v1 | v2 | v3 | x]` where each vector is a column. In Maple enter `<<4,3,-7> | <-1,-4,-8> | <1,2,2> | <x,y,z>>`.

Row-reduce. For Q17, the answer condition(s) come from the last row. (Worked: reduces to reveal a relation like a single equation.)

**Condition answer format (Maple):** `2*x - y + 3*z = 0` (single) or `{2*x - y + 3*z = 0, 4*y - z = 0}` (multiple), or `NONE`.

---

## Type A7 — Polynomials: augmented matrix + independence + combo (Q19, Q20)
(a) Build augmented matrix from `μ₁r₁ + μ₂r₂ + μ₃r₃ = q` (polynomials in P₂).
(b) Given echelon form U, decide independence (Yes/No) + reason, then give the linear combination.

**Part (a):** each polynomial `a + bt + ct²` becomes a column `(a, b, c)ᵀ`. Columns = r1,r2,r3, then q as last column (augment). Enter without bar.
Q19: r1=1+3t+5t², r2=2+3t+t², r3=5+8t+4t², q=1+t+t²:
```
<<1,3,5>|<2,3,1>|<5,8,4>|<1,1,1>>
```
(coefficients ordered constant, t, t² — i.e. bottom-up.)

**Part (b):** 
- **Independence:** the three polynomials are independent **iff** the first 3 columns of U are all leading columns (pivot in each). If any of the first 3 columns is non-leading → **dependent**.
  - Q19 U = rows `[1 2 −3 4; 0 1 7 6; 0 0 0 −3]`: third column has no pivot (last row is 0 in first 3 cols) → **dependent**.
  - Q20 U = `[1 3 1 1; 0 1 −2 4; 0 0 1 2]`: all 3 columns have pivots → **independent**.
- **Reason:** 
  - dependent → "There are non-leading columns in the first 3 columns of U" (or "U has an all-zero row…").
  - independent → "The first 3 columns of U are leading columns".
- **Linear combination:**
  - If **independent**: solve `q = μ₁p₁ + μ₂p₂ + μ₃p₃` from U (back-substitute). Q20: from `[1 3 1 1; 0 1 −2 4; 0 0 1 2]` → μ₃=2, μ₂=4+2·2=8, μ₁=1−3·8−1·2=−25. So `q = −25p1 + 8p2 + 2p3`.
  - If **dependent**: express p₃ in terms of p₁,p₂. Q19: from `[1 2 −3 4; 0 1 7 6; …]` → third column: p₃ = −3·p₁ + 7·p₂. So enter `-3*p1 + 7*p2`.

**Maple answer (no equals sign, use p1/p2/p3):**
- dependent (Q19): `-3*p1 + 7*p2`
- independent (Q20): `-25*p1 + 8*p2 + 2*p3`

**Branches:** polynomial coefficients and the given U change. Method identical.

---

# PART C — MAPLE SYNTAX CHEAT SHEET

| Thing | Maple |
|---|---|
| `eˣ` / `e^(−1)` | `exp(x)` / `exp(-1)` |
| `e` (Euler) | `exp(1)` |
| `ln(25)` | `ln(25)` |
| `sin x, cos x, tan x` | `sin(x), cos(x), tan(x)` |
| power `xⁿ` | `x^n` |
| multiplication | `*` (always, e.g. `2*x`) |
| fraction | `3/4` (leave as fraction; don't write `0.75` unless safe) |
| vector | `<1, 2, 3>` |
| matrix | `<<1,3,5>|<2,3,1>|<5,8,4>|<1,1,1>>` |
| set of equations | `{2*x - y + 3*z = 0, 4*y - z = 0}` |
| "no conditions" | `NONE` |
| "closed" | `CLOSED` |
| antiderivative constant | **do NOT type `+C`** (added automatically) |

**Always use the "Preview" button** to catch syntax errors before submitting.

---

# PART D — STUDY CURRICULUM (to guarantee 16+/20)

Prioritise by (points × reliability). Reduction formulas = 10 bank questions → **master these first** (they're mechanical).

### Week 1 — Integration (≈10–11 marks available)
1. **Reduction formulas** (Types C4a–C4e). Drill stepping up AND down. Learn the 5 recurrences cold:
   - `∫₀¹ xⁿe^(−cx)`: `I_n = −(1/c)e^(−c) + (n/c)I_{n−1}`, `I_0=(1−e^(−c))/c`
   - `∫₁^e (a+lnx)ⁿ`: `I_n = (a+1)ⁿe − aⁿ − nI_{n−1}`, `I_0 = e−1`
   - `∫₁^e (lnx)ⁿ`: `I_n = e − nI_{n−1}`, `I_0=e−1`
   - `∫₀¹ (1−x²)ⁿ`: `I_n = 2n/(2n+1) · I_{n−1}`, `I_0=1`
   - `∫₀¹ (1−x⁴)ⁿ`: `I_n = 4n/(4n+1) · I_{n−1}`, `I_0=1`
2. **sin^m cos^n** coefficient extraction (C3).
3. **Product-to-sum** (C2).
4. **Substitution choice** (C1).

### Week 2 — Multivariable calculus (≈5 marks available)
5. Normal vector to tangent plane (C5).
6. Mixed partial derivative (C6).
7. Chain rule generic f (C7).
8. Chain rule dz/dt (C9).
9. Total differential approx — max error & change (C8).

### Week 3 — Algebra (≈10 marks)
10. **Subspace test** (A4) — memorise the "contains 0 + closed" rules and the C-table.
11. **Closed under + / ·** counterexamples (A5).
12. Span → augmented matrix + conditions (A6).
13. Polynomials → matrix + independence + combo (A7).
14. Definitions: span (A2), independence (A3).
15. T/F spanning/independence (A1).

### Final run-through
- Do the **practice version** (page 3) under the real timer at least twice.
- Practice typing Maple syntax into the boxes and using **Preview**.
- Have the Table of Integrals PDF (Moodle) open mentally for the substitution question.

**Targeting 16/20:** you can drop 4 marks. Safest to be flawless on the mechanical ones (reduction formulas, subspace test, definitions, T/F) and the multivariable chain-rule/derivative questions, so any genuinely hard counterexample or span-condition question is a bonus.
