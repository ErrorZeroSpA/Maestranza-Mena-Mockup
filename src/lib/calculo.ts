/* Calculadora científica (sin eval ni Function) y área de figuras, en mm. */

const FUNCIONES: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, log: Math.log10, ln: Math.log, abs: Math.abs,
};

export function evaluar(texto: string): number {
  const limpio = texto.replace(/π/g, 'pi').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').replace(/\s+/g, '');
  const t: string[] = limpio.match(/sin|cos|tan|sqrt|abs|log|ln|pi|e|\d+(?:\.\d+)?|[()+\-*/^%]/g) ?? [];
  if (!limpio || t.join('') !== limpio) throw new Error('Expresión no reconocida');
  let i = 0;
  const ver = () => t[i];
  const tomar = () => t[i++];
  const cerrar = () => { if (tomar() !== ')') throw new Error('Falta cerrar paréntesis'); };
  const atomo = (): number => {
    const x = tomar();
    if (x === '(') { const v = suma(); cerrar(); return v; }
    if (x === 'pi') return Math.PI;
    if (x === 'e') return Math.E;
    if (x && x in FUNCIONES) {
      if (tomar() !== '(') throw new Error(`Se espera ( después de ${x}`);
      const v = suma(); cerrar(); return FUNCIONES[x](v);
    }
    if (x && /^\d/.test(x)) return Number(x);
    throw new Error('Expresión incompleta');
  };
  const sufijo = (): number => { let a = atomo(); while (ver() === '%') { tomar(); a /= 100; } return a; };
  // el signo se aplica después de la potencia: −2^2 = −4
  const signo = (): number => {
    if (ver() === '+') { tomar(); return signo(); }
    if (ver() === '-') { tomar(); return -signo(); }
    const a = sufijo();
    if (ver() === '^') { tomar(); return a ** signo(); }
    return a;
  };
  const producto = (): number => {
    let a = signo();
    while (ver() === '*' || ver() === '/') { const op = tomar(); const b = signo(); a = op === '*' ? a * b : a / b; }
    return a;
  };
  const suma = (): number => {
    let a = producto();
    while (ver() === '+' || ver() === '-') { const op = tomar(); const b = producto(); a = op === '+' ? a + b : a - b; }
    return a;
  };
  const r = suma();
  if (i !== t.length || !Number.isFinite(r)) throw new Error('Resultado inválido');
  return r;
}

export type Figura = 'poligono' | 'rect' | 'circulo' | 'triangulo' | 'trapecio' | 'compuesta';
export const FIGURAS: { value: Figura; label: string; campos: string[] }[] = [
  { value: 'rect', label: 'Rectángulo', campos: ['Largo (mm)', 'Ancho (mm)'] },
  { value: 'circulo', label: 'Círculo', campos: ['Diámetro (mm)'] },
  { value: 'triangulo', label: 'Triángulo', campos: ['Base (mm)', 'Altura (mm)'] },
  { value: 'trapecio', label: 'Trapecio', campos: ['Base mayor (mm)', 'Base menor (mm)', 'Altura (mm)'] },
  { value: 'poligono', label: 'Polígono irregular (vértices)', campos: [] },
  { value: 'compuesta', label: 'Área compuesta (sumar y restar)', campos: [] },
];

const simple = (tipo: string, x: number, y: number) => (tipo === 'circle' || tipo === 'circulo' ? Math.PI * (x / 2) ** 2 : tipo.startsWith('tri') ? (x * y) / 2 : x * y);

/** Área en mm². `texto` son vértices «x,y» por línea, o piezas «+rect 1000 500; -circulo 100». */
export function areaDe(figura: Figura, [a = 0, b = 0, c = 0]: number[], texto: string): number {
  let area = 0;
  if (figura === 'rect') area = a * b;
  else if (figura === 'circulo') area = simple('circulo', a, 0);
  else if (figura === 'triangulo') area = (a * b) / 2;
  else if (figura === 'trapecio') area = ((a + b) * c) / 2;
  else if (figura === 'poligono') {
    const pts = texto.trim().split(/\n|;/).map((r) => r.trim().split(/[,\s]+/).map(Number));
    if (pts.length < 3 || pts.some((p) => p.length !== 2 || p.some((v) => !Number.isFinite(v)))) throw new Error('Se necesitan al menos 3 vértices «x,y», uno por línea.');
    area = Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  } else {
    for (const trozo of texto.split(/\n|;/).map((x) => x.trim()).filter(Boolean)) {
      const m = trozo.match(/^([+-])\s*(rect|circulo|círculo|triangulo|triángulo)\s+(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?$/i);
      const tipo = m?.[2].toLowerCase().replace('í', 'i').replace('á', 'a') ?? '';
      if (!m || (tipo !== 'circulo' && !m[4])) throw new Error(`No se entiende «${trozo}». Ejemplo: +rect 1000 500; -circulo 100`);
      area += (m[1] === '+' ? 1 : -1) * simple(tipo, Number(m[3]), Number(m[4] ?? 0));
    }
  }
  if (!Number.isFinite(area) || area < 0) throw new Error('El área resultante no es válida.');
  return area;
}
