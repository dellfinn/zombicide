import React from 'react'

/** Geometric heraldic portraits, layered from silhouette to highlights. */
export default function Portrait({ ranger }: { ranger: boolean }) {
  const bright = ranger ? '#91ebd6' : '#ffe1a0'
  const dark = ranger ? '#174241' : '#784422'
  const mid = ranger ? '#357f74' : '#c48941'
  return <svg viewBox="0 0 160 160" aria-hidden="true">
    <circle cx="80" cy="80" r="79" fill={dark}/>
    <circle cx="80" cy="80" r="67" stroke={mid} strokeWidth="2" fill="none"/>
    <path d="M81 2 89 55 126 17 104 61 157 64 110 81 151 116 81 96 12 116 48 81 3 64 56 61 34 17 72 55Z" fill={mid}/>
    <path d="M4 160 15 121 55 102 42 68 50 36 84 13 110 38 122 68 109 103 149 122 160 160Z" fill="#11191f"/>
    {ranger ? <>
      <path d="M19 121 42 52 55 23 101 12 116 37 133 111 113 95 106 61 82 42 55 66 49 92Z" fill={mid}/>
      <path d="M19 121 49 45 55 23 101 12 61 30Z M44 69 76 36 106 47 81 42Z" fill={bright}/>
      <path d="M112 108 123 78 101 12 106 47 76 36 113 66Z" fill={dark}/>
      <path d="M56 70 80 56 103 68 99 89 84 109 65 96Z" fill="#af7354"/>
      <path d="M80 56 56 70 65 96 84 109 75 85Z" fill="#ebba8c"/>
      <path d="M54 63 76 78 61 75ZM104 63 86 78 99 75ZM54 89 80 80 110 88 88 127Z" fill="#17262b"/>
      <path d="M63 72 74 76 66 76ZM98 72 88 76 96 76Z" fill={bright}/>
    </> : <>
      <path d="M42 64 51 33 80 18 109 33 118 65 108 101 80 124 52 101Z" fill="#54616a"/>
      <path d="M80 18 51 33 42 64 74 58 80 124Z" fill="#a2a7a5"/>
      <path d="M43 62 80 50 117 62 109 95 80 115 50 95Z" fill="#151e22"/>
      <path d="M44 70 77 80 80 124 51 101ZM116 70 83 80 80 124 109 101Z" fill="#7c8589"/>
      <path d="M44 70 77 80 80 124 51 101Z" fill="#c9c9b9"/>
      <path d="M40 56 70 48 80 12 90 48 120 56 118 65 87 58 80 99 73 58 42 65Z" fill={mid}/>
      <path d="M40 56 70 48 80 12 80 53 42 65Z" fill={bright}/>
      <path d="M51 66 73 67 70 72ZM109 66 87 67 90 72Z" fill={bright}/>
      <path d="m54 84 15 8m-13 0 14 8m36-16-15 8m13 0-14 8" stroke="#18212a" strokeWidth="4"/>
    </>}
    <path d="M0 160 14 121 50 104 99 132 119 104 153 124 160 160Z" fill={dark}/>
    <path d="M14 121 50 104 115 146 36 120 3 150ZM119 104 153 124 122 117 107 130Z" fill={mid}/>
    <path d="M14 121 50 104 90 130 49 109ZM42 132 54 144 42 156 30 144Z" fill={bright}/>
  </svg>
}
