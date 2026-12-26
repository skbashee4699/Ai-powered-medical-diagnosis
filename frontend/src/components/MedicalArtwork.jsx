// Pure white & light-blue clinical SVG illustrations for MedVision AI

export function ScannerMachineIllustration({ width = 185, height = 130 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 220 150" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Ground shadow */}
      <ellipse cx="110" cy="136" rx="84" ry="8" fill="#BAE6FD" opacity="0.55" />
      {/* Gantry outer ring (MRI / CT Scanner Machine) */}
      <rect x="78" y="18" width="96" height="106" rx="28" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" />
      <rect x="88" y="28" width="76" height="86" rx="22" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.5" />
      {/* Inner bore */}
      <circle cx="126" cy="71" r="27" fill="#0EA5E9" fillOpacity="0.16" stroke="#0284C7" strokeWidth="2" />
      <circle cx="126" cy="71" r="19" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="4 3" />
      {/* Scan laser arc */}
      <path d="M111 71H141" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" className="ecg-line" />
      {/* Medical Cross badge on gantry top */}
      <rect x="118" y="23" width="16" height="16" rx="4" fill="#0284C7" />
      <path d="M126 26.5V35.5M121.5 31H130.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      {/* Patient bed table */}
      <rect x="24" y="84" width="98" height="12" rx="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
      <rect x="34" y="96" width="54" height="34" rx="6" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.5" />
      {/* Control console monitor */}
      <rect x="178" y="64" width="28" height="22" rx="4" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.8" />
      <rect x="182" y="68" width="20" height="14" rx="2" fill="#E0F2FE" />
      <path d="M184 76H188L190 71L193 79L195 75H200" stroke="#0284C7" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="188" y="86" width="8" height="38" rx="3" fill="#BAE6FD" />
      {/* Small floating medical plus marks */}
      <path d="M40 38V48M35 43H45" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="58" cy="26" r="4" fill="#BAE6FD" />
      <path d="M192 34V42M188 38H196" stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function SyringeIllustration({ size = 56 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="#E0F2FE" stroke="#BAE6FD" strokeWidth="1.5" />
      <g transform="rotate(-45 32 32)">
        {/* Plunger top */}
        <rect x="26" y="10" width="12" height="3.5" rx="1.5" fill="#0284C7" />
        <rect x="30.5" y="13.5" width="3" height="9" fill="#38BDF8" />
        {/* Barrel */}
        <rect x="24" y="22.5" width="16" height="23" rx="3" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
        {/* Fluid inside */}
        <rect x="26" y="31" width="12" height="12.5" rx="1.5" fill="#7DD3FC" opacity="0.7" />
        {/* Graduation ticks */}
        <path d="M27 27H31M27 32H32M27 37H31" stroke="#0284C7" strokeWidth="1.4" strokeLinecap="round" />
        {/* Needle base & needle */}
        <rect x="29" y="45.5" width="6" height="4" rx="1" fill="#0284C7" />
        <path d="M32 49.5V56" stroke="#0369A1" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  )
}

export function MedicalReportIllustration({ width = 120, height = 96 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 120 96" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="60" cy="86" rx="44" ry="6" fill="#BAE6FD" opacity="0.5" />
      <rect x="30" y="12" width="60" height="72" rx="8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.2" />
      <rect x="46" y="7" width="28" height="10" rx="4" fill="#38BDF8" />
      <rect x="39" y="26" width="16" height="16" rx="4" fill="#E0F2FE" stroke="#7DD3FC" />
      <path d="M47 29.5V38.5M42.5 34H51.5" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
      <rect x="61" y="28" width="20" height="4" rx="2" fill="#BAE6FD" />
      <rect x="61" y="36" width="14" height="4" rx="2" fill="#E0F2FE" />
      <path d="M39 58H50L54 50L59 64L63 55H81" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="39" y="70" width="42" height="4" rx="2" fill="#E0F2FE" />
    </svg>
  )
}

export function EcgPulseLine({ width = 140, height = 26 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 160 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="ecg-line">
      <path
        d="M2 15H38L44 7L51 23L58 4L65 20L71 15H96L103 9L110 21L117 15H158"
        stroke="#0EA5E9"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
