// mascot.js — кролик-талисман для комнаты ожидания. Нарисован в SVG (векторная 2D-графика),
// а «оживает» за счёт CSS-анимаций в index.html: дышит, моргает, шевелит ушами и трясёт подарком.
// Стиль старой открытки: плоские краски, чёрный контур, тени — растровыми точками (#dots из index.html).
export const bunnySvg = count => `
<div class="mascot">
  <svg viewBox="0 0 320 320" role="img" aria-label="Кролик трясёт подарком">
    <defs>
      <clipPath id="circ"><circle cx="160" cy="160" r="150"/></clipPath>
    </defs>
    <g clip-path="url(#circ)">
      <rect width="320" height="320" fill="#2c4a63"/><rect x="160" width="160" height="320" fill="url(#dots)" opacity=".7"/>
      <!-- ёлки на фоне -->
      <g fill="#2f5d46" stroke="#2b1a12" stroke-width="2.5" stroke-linejoin="round"><path d="M40 250 L78 120 L116 250Z"/><path d="M95 255 L125 160 L155 255Z" fill="#3f7458"/>
        <path d="M215 255 L248 140 L281 255Z" fill="#3f7458"/><path d="M255 250 L290 110 L325 250Z"/></g>
      <g fill="#f2c94c"><circle cx="70" cy="70" r="2"/><circle cx="250" cy="60" r="2.5"/><circle cx="110" cy="40" r="1.5"/><circle cx="215" cy="95" r="1.6"/><circle cx="40" cy="150" r="1.8"/><circle cx="290" cy="170" r="1.5"/></g>
      <!-- сугроб -->
      <ellipse cx="160" cy="300" rx="190" ry="62" fill="#e6d3ab" stroke="#2b1a12" stroke-width="2.5"/><ellipse cx="90" cy="290" rx="90" ry="40" fill="#f6eedb" stroke="#2b1a12" stroke-width="2.5"/>

      <g class="bun" stroke="#2b1a12" stroke-width="2.4" stroke-linejoin="round">
        <!-- уши (за головой) -->
        <g class="ear ear-l"><ellipse cx="132" cy="72" rx="17" ry="46" fill="#f2dfc3" transform="rotate(-12 132 72)"/><ellipse cx="132" cy="76" rx="8" ry="33" fill="#f1b3aa" transform="rotate(-12 132 76)"/></g>
        <g class="ear ear-r"><ellipse cx="190" cy="72" rx="17" ry="46" fill="#f2dfc3" transform="rotate(12 190 72)"/><ellipse cx="190" cy="76" rx="8" ry="33" fill="#f1b3aa" transform="rotate(12 190 76)"/></g>
        <!-- тело и лапки-ноги -->
        <ellipse cx="160" cy="258" rx="62" ry="66" fill="#f2dfc3"/>
        <ellipse cx="160" cy="268" rx="40" ry="46" fill="#f8ecd9" stroke="none"/>
        <ellipse cx="122" cy="318" rx="28" ry="13" fill="#ead2b0"/><ellipse cx="198" cy="318" rx="28" ry="13" fill="#ead2b0"/>
        <!-- голова -->
        <ellipse cx="160" cy="150" rx="58" ry="52" fill="#f2dfc3"/>
        <g class="eyes"><ellipse cx="139" cy="146" rx="6" ry="8" fill="#3a2a22"/><ellipse cx="181" cy="146" rx="6" ry="8" fill="#3a2a22"/>
          <circle cx="141" cy="143" r="2.2" fill="#fff" stroke="none"/><circle cx="183" cy="143" r="2.2" fill="#fff" stroke="none"/></g>
        <ellipse cx="124" cy="166" rx="10" ry="6" fill="#e08a7a" opacity=".6" stroke="none"/><ellipse cx="196" cy="166" rx="10" ry="6" fill="#e08a7a" opacity=".6" stroke="none"/>
        <path d="M155 158 Q160 155 165 158 Q160 165 155 158Z" fill="#e88e8a"/>
        <path d="M151 167 Q155.5 173 160 166 Q164.5 173 169 167" fill="none" stroke="#3a2a22" stroke-width="2.4" stroke-linecap="round"/>
        <g stroke="#cdb594" stroke-width="1.6" stroke-linecap="round"><path d="M118 158 L96 154"/><path d="M118 164 L97 166"/><path d="M202 158 L224 154"/><path d="M202 164 L223 166"/></g>
        <!-- шарф -->
        <path d="M112 192 Q160 214 208 192 L210 208 Q160 230 110 208Z" fill="#b3322b"/>
        <path d="M122 204 L112 246 L132 248 L138 210Z" fill="#8e2420"/>
      </g>

      <!-- подарок в лапках: эта группа трясётся -->
      <g class="gift" stroke="#2b1a12" stroke-width="2.2" stroke-linejoin="round">
        <rect x="124" y="226" width="72" height="56" rx="4" fill="#b3322b"/>
        <rect x="155" y="226" width="10" height="56" fill="#e0b45a"/>
        <rect x="118" y="216" width="84" height="15" rx="3" fill="#8e2420"/>
        <rect x="155" y="216" width="10" height="15" fill="#e0b45a"/>
        <path d="M160 216 C146 196 128 204 140 214Z M160 216 C174 196 192 204 180 214Z" fill="#e0b45a" stroke="#2b1a12" stroke-width="2"/>
        <ellipse cx="121" cy="256" rx="15" ry="19" fill="#f2dfc3"/><ellipse cx="199" cy="256" rx="15" ry="19" fill="#f2dfc3"/>
      </g>
    </g>
    <circle cx="160" cy="160" r="150" fill="none" stroke="#2b1a12" stroke-width="4"/>
  </svg>
  <div class="bubble"><b id="bubbleCount">${count}</b><span>в игре</span></div>
</div>`;
