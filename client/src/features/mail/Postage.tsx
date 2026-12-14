// Small pixel illustrations share the room's ivory, oak and twilight blues.
export function LetterMark() {
  return (
    <svg className="letter-mark" aria-hidden="true" width="48" height="36" viewBox="0 0 32 24" shapeRendering="crispEdges">
      <path fill="#ad7855" d="M1 10h6v1H1zm2 3h4v1H3zm-3 3h7v1H0z" />
      <path fill="#693d30" d="M9 5h21v1h1v14h-1v1H9v-1H8V6h1z" />
      <path fill="#df9550" d="M9 6h21v13H9z" />
      <path fill="#ffdda0" d="M9 8h21v10H9z" />
      <path fill="#bc7446" d="m9 18 10-8 11 8v1H9z" />
      <path fill="#fff1c5" d="m10 19 9-8 10 8z" />
      <path fill="#a15d36" d="m9 6 10 10L30 6z" />
      <path fill="#fff8db" d="m9 6 10 8L30 6z" />
      <path fill="#ac3029" d="M16 12h1v-1h2v1h1v-1h2v1h1v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z" />
      <path fill="#ec5940" d="M17 12h2v1h1v-1h2v2h-1v1h-3v-1h-1z" />
      <path fill="#db8e26" d="M4 2h1v2h2v1H5v2H4V5H2V4h2zm22-2h1v1h1v1h-1v1h-1V2h-1V1h1z" />
    </svg>
  )
}

export function Postmark() {
  return (
    <svg className="postmark" aria-hidden="true" viewBox="0 0 104 62" width="104" height="62">
      <g transform="rotate(8 75 30)">
        <path fill="#fff1ce" stroke="#be9160" strokeWidth="2" strokeDasharray="3 2" d="M54 4h42v52H54z" />
        <g shapeRendering="crispEdges">
          <path fill="#efb675" d="M58 8h34v44H58z" />
          <path fill="#f7cf91" d="M58 18h34v24H58z" />
          <path fill="#ffefb1" d="M78 13h6v2h2v6h-2v2h-6v-2h-2v-6h2z" />
          <path fill="#a57969" d="m58 29 11-12 11 13 8-6 4 4v14H58z" />
          <path fill="#fff3ca" d="m63 24 6-7 6 7-6-3z" />
          <path fill="#587974" d="M58 31h6v-3h6v2h6v3h6v-3h10v22H58z" />
          <path fill="#a9c8ae" d="M58 35h34v14H58z" />
          <path fill="#fff0af" d="M74 36h9v1h-9zm3 3h4v1h-4zm-6 4h8v1h-8z" />
          <path fill="#284947" d="M58 44h4V30h2v14h4v2h8v3h8v-6h8v9H58zM63 23l-5 10h3l-3 6h11l-4-6h2zM88 28l-5 11h3l-4 5h10V36z" />
        </g>
      </g>
      <g fill="none" stroke="#86553b" strokeWidth="1.4" opacity=".53">
        {[0, 5, 10].map(y => <path key={y} transform={`translate(0 ${y})`} d="M3 30q10-7 20-1t21 0q10-6 20 0" />)}
        <circle cx="56" cy="34" r="14" />
        <circle cx="56" cy="34" r="11" strokeDasharray="2 2" />
      </g>
    </svg>
  )
}
