# MATH1231/1241 Lab Test 2 — Full Question Log & Cram Curriculum

Target: **16/20 or higher** (mirror Lab Test 1's 19.5/20). Every answer is entered in **Maple syntax**.

> Exam: **Fri 13 Nov 2026** (Week 9). Prep deadline: **Wed 11 Nov 2026**.

**⚠️ KEY DIFFERENCE vs Lab Test 1: Maple IS available.** Use it for **every** question — even the ones that say "you don't need Maple". Solving by Maple is the most reliable route to full marks.

**🎯 MAPLE-FIRST STRATEGY:** for every question below, the Maple command is the *primary* method. The "by hand" note is only a fallback if Maple gives something unexpected. Memorise the Part C command cheat sheet.

Two question banks (23 questions total): **calculus bank (11 questions)** + **algebra bank (12 questions)**. All **2 marks each**. Test is 40 minutes, single attempt.

---

# PART A — CALCULUS BANK (11 questions)

## Type C1 — Separable ODE, initial value problem (Q1, Q2)

> "Solve dy/dx = x^p y^q (or x^p y), y(x0)=y0. First give f(y), g(x) such that ∫f(y)dy = ∫g(x)dx, then the solution y."

**Maple (solve y directly):**
```maple
dsolve({diff(y(x),x) = x^6*y(x)^2, y(-1) = 5}, y(x))
```
→ `y(x) = 35/(2 - 5*x^7)`. Enter the right-hand side (no `y(x)=`).

**The f(y), g(x) box** is just the two separated sides, written by inspection (no Maple needed — it's literally `1/y^2` and `x^6`). For `dy/dx = x^6 y^2`, separate `dy/y^2 = x^6 dx` → `f(y)=1/y^2`, `g(x)=x^6`.

For Q2 `dy/dx = x^2 y` → `dsolve({diff(y(x),x)=x^2*y(x), y(0)=1}, y(x))` → `exp(x^3/3)`.

**Maple answers:**
```
1/y^2, x^6         (f(y),g(x) box — comma separated)
35/(2 - 5*x^7)     (y box)
```

---

## Type C2 — Exact ODE, select all (Q3)

> "Select all the exact ODEs."

**Maple (exactness test):** an ODE `M dx + N dy = 0` is exact iff `diff(M,y) - diff(N,x) = 0`. For each option:
```maple
M := 3*x^4*y^2 + 2:  N := 4*x^3*y^3 - 1:
diff(M, y) - diff(N, x);   # 0 → exact, nonzero → not exact
```
Just run the check on each candidate and tick the ones that give 0.

Worked (Q3): options `(cos x(4x+4y)+4sin x)dx + 4sin x dy` and `(3x²y⁴+2)dx + (4x³y³−1)dy` are exact; the other two aren't.

**Answer:** tick checkboxes (no Maple text entered).

---

## Type C3 — Particular solution, undetermined coefficients (Q4)

> "Find y_p(x) for y'' − 6y' + 9y = 12x."

**Maple (general solution, then extract the particular part):**
```maple
dsolve({diff(y(x),x,x) - 6*diff(y(x),x) + 9*y(x) = 12*x}, y(x))
```
→ `y(x) = _C1*exp(3*x) + _C2*x*exp(3*x) + 4/3*x + 8/9`.

The **particular solution is everything NOT multiplied by `_C1` or `_C2`**: `4/3*x + 8/9`.

**Maple answer:** `(4/3)*x + 8/9`.

*(Hand rule, only if Maple unavailable: RHS polynomial → guess same-degree `ax+b`, substitute and match coefficients. Multiply the guess by x if the RHS overlaps y_h.)*

---

## Type C4 — Maple: solve 2nd-order ODE (Q5–Q8) *4 variants*

> "Solve y·y'' + c·(y')² = 0 with y(0)=…, y'(0)=…." (c ∈ {1, −1/2, −2/3, 4})

**Maple:**
```maple
dsolve({y(x)*diff(y(x),x,x) + c*diff(y(x),x)^2 = 0, y(0)=3, D(y)(0)=9}, y(x))
```
Enter the output **without `y(x)=`**. Q5 (c=1): `sqrt(54*x + 9)`.

**Key Maple syntax:** `y(x)` not `y`; `diff(y(x),x,x)` = y''; `diff(y(x),x)` = y'; `D(y)(0)` = y'(0).

---

## Type C5 — Taylor series coefficients (Q9)

> "Taylor series of e^{2x} sin(3x) about 0 → find a0, a6, and A where a6 = A·f^(6)(0)."

**Maple:**
```maple
taylor(exp(2*x)*sin(3*x), x=0, 7)
```
Read coefficients directly. `a0` = constant term = `0`; `a6` = coefficient of x^6 = `-23/14400`; `A = 1/6! = 1/720`.

**Rule:** `a_k = f^(k)(a)/k!`; the "A" box is always `1/k!`; `a0` is always `f(0)`.

**Maple answers:**
```
0
-23/14400
1/720
```

---

## Type C6 — Maple programming: iteration procedure (Q10)

> "a[0]=0, a[n+1]=sin((1+a[n]^p)^2). Fill the procedure skeleton; compute f(…)."

Fill the skeleton (dropdowns) and run:
```maple
Digits := 30;
f := proc(m)
  local a, i;
  a[0] := 0;
  for i from 1 to m do
    a[i] := evalf(sin((1 + a[i-1]^p)^2));
  end do;
  if abs(a[m]-a[m-1]) < 10^(-16) then
    return a[m];
  else
    return -1;
  end if;
end proc;
```
Then `f(11)` and `f(25)`, **copy-paste** the decimals.

---

## Type C7 — Maple programming: for-loop sum + recurrence (Q11)

**(a)** for-loop sum, k from 3 to 40 (38 lines): fill dropdowns; body prints the sum.
**(b)** recurrence `a[n+1] = a[n] − c·a[n−1] + a[n−2]`, find a[100]:
```maple
a[1] := 1: a[2] := 0: a[3] := 0:      # values vary
for n from 3 to 99 do
  a[n+1] := a[n] - c*a[n-1] + a[n-2];
end do:
a[100];
```
**Copy-paste** the value.

---

# PART B — ALGEBRA BANK (12 questions)

## Type A1 — Basis & dimension from RREF (Q1–Q4) *4 variants*

> "5 vectors in R³, matrix A = (v1..v5), row-reduced to U. (1) dim(W); (2) basis; (3) v5 as a combination."

**Maple (dimension):** `Rank(U)` = dimension (number of pivots).

**Basis:** read the pivot columns from U; take the original vectors at those columns (leftmost). This is instant by eye — no Maple needed.

**Combination:** express v5's column of U in terms of the pivot columns. Use `LinearSolve`:
```maple
LinearSolve( <<1,0,0>|<3,1,0>|<-1,-2,1>>, <-1,-1,2> )
```
→ `<-8, 3, 2>`, so `v5 = -8*v1 + 3*v2 + 2*v3`.

Worked (Q1): `U=[1 3 −1 2 −1; 0 1 −2 4 −1; 0 0 1 −1 2]` → Rank 3, basis `{v1,v2,v3}`, combo `-8*v1+3*v2+2*v3`.

**Maple answers:**
```
3
{v1, v2, v3}
-8*v1 + 3*v2 + 2*v3
```

**Format rules:** basis = `{v1, v2, v3}` (braces); combo = `-8*v1 + 3*v2 + 2*v3` (no `=`, `*` for scalar mult).

---

## Type A2 — Nullity + kernel membership (Q5)

> "4×5 matrix A (20 entries). (a) nullity(A); (b) select statements about ker(A)."

**Maple:**
```maple
A := Matrix(4, 5, [ ...20 entries... ]);   # paste, watching row/col order
Rank(A)            # nullity = 5 - Rank(A)
```
For membership, test `A . < v1,v2,v3,v4,v5 >` and check it's the zero vector.

**Fast facts (no computation):** `(0,0,0,0,0)` is always in ker; ker(A) ⊂ R^#cols (here R⁵). For the specific vectors, multiply with Maple.

---

## Type A3 — Rank + image membership (Q6)

> "5×4 matrix A. (a) rank(A); (b) select statements about im(A)."

**Maple:** `Rank(A)`.

**Fast facts:** `(0,0,0,0,0)` is in im(A) (5 components, matching R^5); `(0,0,0,0)` is wrong dimension. **im(A) ⊂ R^#rows** (here R⁵). For specific vectors, check `A.x = b` is consistent via `LinearSolve(A, b)`.

---

## Type A4 — rank + nullity + basis for image (Q7)

> "3×6 matrix A, RREF U. State rank, nullity, basis for im(A) (leftmost)."

**Maple:** `Rank(U)` = rank; nullity = `6 - Rank(U)`.

**Basis for im(A)** = the original columns a_i at the pivot columns. Worked: U has pivots in cols 1,4 → basis `{a1, a4}`.

---

## Type A5 — rank + nullity + basis for kernel (Q8)

> "4×4 matrix A, RREF U. State rank, nullity, basis for ker(A)."

**Maple:** `NullSpace(A)` returns the basis vectors for ker(A) directly (if you have A, not just U). `Rank(U)` = rank; nullity = `4 - Rank(U)`.

If you only have U, solve Ax=0 (free variables → basis vectors). Worked: U=[1 0 2 9; 0 1 −8 −8; 0 0 0 0; 0 0 0 0] → basis `{<-2,8,1,0>, <-9,8,0,1>}`.

---

## Type A6 — Eigenvalues & eigenvectors (Q9)

> "(a) 2×2 char poly (5−λ)(X−λ)−Y, find X,Y. (b) eigenvalues of λ²+7λ+12. (c) 3×3 C: eigenvalue from eigenspace, eigenvector via row-reduction."

**Maple:**
```maple
CharacteristicPolynomial(<<5,4>|<-8,-7>>, lambda)   # (a) → read X, Y
factor(lambda^2 + 7*lambda + 12)                     # (b) → -3, -4
Eigenvalues(C)                                       # (c) → all eigenvalues
Eigenvectors(C)                                      # (c) → eigenvalues + eigenvectors
```

- **(a)** p(λ) = (5−λ)(−7−λ) − 4·(−8) → `X = −7`, `Y = −32`.
- **(b)** (λ+3)(λ+4) → `−3, −4`.
- **(c)** μ1 = (C diagonal) − (U1 diagonal); eigenvector from the Gaussian-elimination app + back-substitution (that part is graded, so do it in the app).

---

## Type A7 — Diagonalisation & A^n (Q10)

> "2×2 A with eigenpairs (λ1,v1),(λ2,v2). (1) find M, D with A=MDM⁻¹. (2) find A^n."

**Maple:**
```maple
Eigenvectors(A)                     # gives M (eigenvector columns) and D (eigenvalues)
```
Then `A^n = M . D^n . M^(-1)`.

Given (2,(−5,−1)) and (−3,(−1,4)): `M = <<-5,-1>|<-1,4>>`, `D = <<2,0>|<0,-3>>`.

**Maple answer (list of two matrices):**
```
[ <<-5,-1>|<-1,4>> , <<2,0>|<0,-3>> ]
```
For A^n: `M . D^n . M^(-1)` in Maple, then paste (or `(1/k)*<<...>|<...>>` scalar form).

---

## Type A8/A9 — Maple programming (Q11, Q12)

Identical to C6/C7. See Part A.

---

# PART C — MAPLE COMMAND CHEAT SHEET (MEMORISE)

| Task | Maple command |
|---|---|
| Solve ODE | `dsolve({y(x)*diff(y(x),x,x) + c*diff(y(x),x)^2 = 0, y(0)=3, D(y)(0)=9}, y(x))` |
| Solve 1st-order IVP | `dsolve({diff(y(x),x)=x^6*y(x)^2, y(-1)=5}, y(x))` |
| 2nd derivative | `diff(y(x), x, x)` |
| 1st derivative | `diff(y(x), x)` |
| y'(0) | `D(y)(0)` |
| Taylor series | `taylor(exp(2*x)*sin(3*x), x=0, 7)` |
| Rank | `Rank(A)` |
| Nullspace (basis for ker) | `NullSpace(A)` |
| Solve Ax=b (coeffs) | `LinearSolve(A, b)` |
| Eigenvalues | `Eigenvalues(A)` |
| Eigenvectors | `Eigenvectors(A)` |
| Char polynomial | `CharacteristicPolynomial(A, lambda)` |
| Factor polynomial | `factor(lambda^2 + 7*lambda + 12)` |
| Partial-derivative check | `diff(M, y) - diff(N, x)` |
| Matrix | `<<a,b>|<c,d>>` (columns), `Matrix(4,5,[...])` |
| Vector | `<1, 2, 3>` |
| Matrix·vector | `A . <1,2,3>` (use `.` not `*`) |
| Matrix power | `D^n`, `M.D^n.M^(-1)` |
| Digits | `Digits := 30` |
| for loop | `for i from 1 to m do ... end do;` |
| evalf / sum / print | `evalf(...)`, `sum(...)`, `print(...)` |

**Syntax traps (same as LT1):**
- `exp(x)` for e^x; `exp(1)` for e.
- Always `*` for multiplication.
- Matrix multiply uses `.`; scalar multiply uses `*`.
- **Matrix entry order:** `Matrix(4,5,[...])` is row-major by default, but Möbius copy-paste sequences are often **column-major** (down each column). Watch this — if Rank looks wrong, you probably transposed. Rebuild with `<<col1|col2|...>>` column syntax to be safe.
- Sets: `{v1, v2, v3}`; combos: `-8*v1 + 3*v2 + 2*v3`.

---

# PART D — STUDY CURRICULUM

Prioritise by (marks × reliability). **Maple questions are near-free marks once you know the commands** — master Part C first.

### Week 1 — Maple commands + the Maple questions (≈10 marks)
1. **Part C cheat sheet** — memorise `dsolve`, `Rank`, `NullSpace`, `LinearSolve`, `Eigenvalues`, `Eigenvectors`, `CharacteristicPolynomial`, `taylor`, `factor`.
2. **C4** (2nd-order ODE, 4 variants) — drill `dsolve`.
3. **C6/C7/A8/A9** (for loops, iteration, recurrence) — drill the procedure skeleton.
4. **C5** (Taylor) — `taylor(...)`.

### Week 2 — Linear algebra via Maple (≈10 marks)
5. **A1** (basis/dimension) — `Rank(U)` + `LinearSolve` for the combo.
6. **A2/A3/A4/A5** (rank/nullity/kernel/image) — `Rank`, `NullSpace`, `LinearSolve`.
7. **A6** (eigenvalues) — `Eigenvalues`, `Eigenvectors`, `CharacteristicPolynomial`, `factor`.
8. **A7** (diagonalisation) — `Eigenvectors` + `M.D^n.M^(-1)`.

### Week 3 — ODEs via dsolve (≈6 marks)
9. **C1** (separable IVP) — `dsolve`.
10. **C2** (exact) — `diff(M,y)-diff(N,x)`.
11. **C3** (particular) — `dsolve`, pick the non-`_C` part.

### Final run-through
- Do the **practice version** (40 min, timed) at least twice, using Maple for everything.
- Practice copy-pasting Maple output into Möbius and using the **Preview** button.
- Watch the **matrix row/column order** trap on the nullity/rank questions.

**Targeting 16/20:** Maple questions (C4–C7, A8, A9) ≈ 8 marks near-guaranteed; linear algebra (A1–A7) ≈ 10 more via `Rank`/`NullSpace`/`Eigenvectors`; ODEs (C1–C3) ≈ 6 via `dsolve`. Comfortably 16+.
