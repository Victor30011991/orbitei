/** Logo do Orbitei (planeta com anel + nome), para fundo escuro. Desenho igual ao de public/inicio/img/logo-escuro.svg. */
export function OrbiteiLogo({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="-273 -840 3694 1139" role="img" aria-label="Orbitei" focusable="false">
      <defs>
        <mask id="orbitei-logo-anel" maskUnits="userSpaceOnUse" x="-273" y="-840" width="3694" height="1139">
          <rect x="-273" y="-840" width="3694" height="1139" fill="#fff" />
          <path d="M-193 -237 A496 119 0 0 0 799 -237" transform="rotate(-16 303 -237)" fill="none" stroke="#000" strokeWidth="122" />
        </mask>
      </defs>
      <path d="M-193 -237 A496 119 0 0 1 799 -237" transform="rotate(-16 303 -237)" fill="none" stroke="#D2702F" strokeWidth="42" strokeLinecap="round" />
      <circle cx="303" cy="-237" r="284" fill="#EFEBE1" mask="url(#orbitei-logo-anel)" />
      <g transform="rotate(-16 303 -237)">
        <path d="M-193 -237 A496 119 0 0 0 799 -237" fill="none" stroke="#D2702F" strokeWidth="42" strokeLinecap="round" />
        <circle cx="-54" cy="-155" r="58" fill="#D2702F" />
      </g>
      <path
        d="M841 0V-474H1022L1027 -436Q1056 -453 1101.0 -467.0Q1146 -481 1192 -484V-344Q1166 -342 1135.5 -337.0Q1105 -332 1076.5 -324.5Q1048 -317 1029 -308V0ZM1551 10Q1505 10 1470.5 -2.5Q1436 -15 1407 -37L1398 0H1235V-674H1423V-457Q1447 -470 1479.5 -477.0Q1512 -484 1545 -484Q1651 -484 1711.5 -427.5Q1772 -371 1772 -241Q1772 -114 1712.0 -52.0Q1652 10 1551 10ZM1497 -126Q1541 -126 1560.5 -152.5Q1580 -179 1580 -239Q1580 -300 1559.5 -324.0Q1539 -348 1497 -348Q1451 -348 1423 -323V-155Q1454 -126 1497 -126ZM1865 -537V-673H2068V-537ZM1880 0V-337H1811L1827 -474H2068V0ZM2351 10Q2256 10 2213.0 -38.0Q2170 -86 2170 -168V-335H2108V-474H2170V-571L2358 -616V-474H2467L2460 -335H2358V-182Q2358 -152 2373.0 -139.5Q2388 -127 2419 -127Q2448 -127 2478 -137V-12Q2425 10 2351 10ZM2779 10Q2696 10 2632.5 -17.5Q2569 -45 2533.5 -100.0Q2498 -155 2498 -236Q2498 -349 2562.0 -416.5Q2626 -484 2753 -484Q2869 -484 2934.5 -425.0Q3000 -366 3000 -264V-181H2671Q2684 -143 2722.0 -127.0Q2760 -111 2825 -111Q2866 -111 2907.5 -118.5Q2949 -126 2974 -136V-23Q2904 10 2779 10ZM2671 -283H2838V-300Q2838 -328 2820.5 -346.0Q2803 -364 2759 -364Q2710 -364 2690.5 -343.5Q2671 -323 2671 -283ZM3093 -537V-673H3296V-537ZM3108 0V-337H3039L3055 -474H3296V0Z"
        fill="#EFEBE1"
      />
    </svg>
  );
}
