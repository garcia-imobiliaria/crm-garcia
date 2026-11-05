type Ponto = readonly [number, number];
/** Distância simétrica de vértices à borda, em metros, independente do início e sentido do anel. */
export function mesmoTerreno(a: readonly Ponto[], b: readonly Ponto[]) {
	if (a.length < 3 || b.length < 3) return false;
	const origem = a[0]!,
		escala = 111195,
		cos = Math.cos((origem[1] * Math.PI) / 180);
	const plano = (p: Ponto): Ponto => [
		(p[0] - origem[0]) * cos * escala,
		(p[1] - origem[1]) * escala,
	];
	const x = a.map(plano),
		y = b.map(plano);
	const area = (r: Ponto[]) =>
		Math.abs(
			r.reduce((s, p, i) => {
				const q = r[(i + 1) % r.length]!;
				return s + p[0] * q[1] - q[0] * p[1];
			}, 0),
		) / 2;
	const aa = area(x),
		bb = area(y);
	if (!aa || Math.abs(aa - bb) > Math.max(aa, bb) * 0.03) return false;
	const margem = Math.min(2, Math.max(0.15, Math.sqrt(aa) * 0.015));
	function perto(r: Ponto[], v: Ponto[]) {
		return r.every((p) =>
			v.some((q, i) => {
				const t = v[(i + 1) % v.length]!,
					dx = t[0] - q[0],
					dy = t[1] - q[1],
					k = Math.max(
						0,
						Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1)),
					);
				return Math.hypot(p[0] - q[0] - k * dx, p[1] - q[1] - k * dy) <= margem;
			}),
		);
	}
	return perto(x, y) && perto(y, x);
}
