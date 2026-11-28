/** The hero illustration: one stream of visitors forks into two paths.
 *  Ticks on each path are form fields; dots that stop early are visitors who abandoned. */
export function ForkGraphic() {
  const A = 'M260 400 C260 300 260 270 200 220 C140 170 110 140 110 40';
  const B = 'M260 400 C260 300 260 270 320 220 C380 170 410 140 410 40';
  const aTicks = [0.42, 0.52, 0.62, 0.72, 0.82, 0.92];
  const bTicks = [0.55, 0.72, 0.89];
  const dotsA = [
    { begin: 0, dur: 4.2, stop: 0.62 },
    { begin: 0.9, dur: 4.2, stop: 1 },
    { begin: 1.7, dur: 4.2, stop: 0.48 },
    { begin: 2.6, dur: 4.2, stop: 0.78 },
    { begin: 3.4, dur: 4.2, stop: 1 },
  ];
  const dotsB = [
    { begin: 0.4, dur: 3.6, stop: 1 },
    { begin: 1.2, dur: 3.6, stop: 1 },
    { begin: 2.1, dur: 3.6, stop: 0.66 },
    { begin: 2.9, dur: 3.6, stop: 1 },
  ];
  return (
    <svg viewBox="0 0 520 440" className="fork" aria-hidden>
      <defs>
        <linearGradient id="trunk" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#8EA6FF" stopOpacity="0" />
          <stop offset="1" stopColor="#8EA6FF" stopOpacity="0.7" />
        </linearGradient>
        <path id="pa" d={A} />
        <path id="pb" d={B} />
      </defs>
      <use href="#pa" className="fork-path fork-path--a" />
      <use href="#pb" className="fork-path fork-path--b" />
      <path d="M260 440 L260 300" stroke="url(#trunk)" strokeWidth="3" />
      {aTicks.map((t) => (
        <circle key={`a${t}`} r="3.5" className="tick tick--a">
          <animateMotion dur="0.001s" fill="freeze" keyPoints={`${t};${t}`} keyTimes="0;1" calcMode="linear">
            <mpath href="#pa" />
          </animateMotion>
        </circle>
      ))}
      {bTicks.map((t) => (
        <circle key={`b${t}`} r="3.5" className="tick tick--b">
          <animateMotion dur="0.001s" fill="freeze" keyPoints={`${t};${t}`} keyTimes="0;1" calcMode="linear">
            <mpath href="#pb" />
          </animateMotion>
        </circle>
      ))}
      {[...dotsA.map((d) => ({ ...d, p: '#pa', c: 'a' })), ...dotsB.map((d) => ({ ...d, p: '#pb', c: 'b' }))].map((d, i) => (
        <circle key={i} r="5" opacity="0" className={`runner runner--${d.c} ${d.stop < 1 ? 'runner--drop' : ''}`}>
          <animateMotion dur={`${d.dur}s`} begin={`${d.begin}s`} repeatCount="indefinite" keyPoints={`0;${d.stop};${d.stop}`} keyTimes="0;0.75;1" calcMode="linear">
            <mpath href={d.p} />
          </animateMotion>
          <animate attributeName="opacity" dur={`${d.dur}s`} begin={`${d.begin}s`} repeatCount="indefinite" values={d.stop < 1 ? '0;1;1;0' : '0;1;1;1'} keyTimes="0;0.08;0.75;1" />
        </circle>
      ))}
      <g className="fork-label">
        <text x="110" y="22" textAnchor="middle">A · six fields</text>
        <text x="410" y="22" textAnchor="middle">B · three fields</text>
        <text x="272" y="430">visitors</text>
      </g>
    </svg>
  );
}
