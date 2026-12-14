const paths={
 cup:'<path d="M6 3h12v4c0 5-2.5 8-6 8S6 12 6 7V3Zm0 2H2c0 5 1.7 7 6 7m10-7h4c0 5-1.7 7-6 7M12 15v4m-5 2h10M9 19h6l1 2H8z"/>',
 world:'<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5C6.5 7 6.5 17 12 21.5 17.5 17 17.5 7 12 2.5Z"/>',
 music:'<path d="M9 17V6L21 3V15M9 10L21 7"/><ellipse cx="5.8" cy="17.7" rx="3.3" ry="2.8" fill="currentColor"/><ellipse cx="17.7" cy="15.3" rx="3.3" ry="2.8" fill="currentColor"/>',
 silent:'<path d="M4 3l16 18M9 17v-6m2-6 10-2v12M14 9l7-2"/><ellipse cx="5.8" cy="17.7" rx="3.3" ry="2.8" fill="currentColor"/>',
 link:'<path d="M9 15l6-6m-4-3 2-2a5 5 0 0 1 7 7l-3 3m-4 4-2 2a5 5 0 0 1-7-7l3-3"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4c0-1-.5-2-2-2H4C3 2 2 3 2 4v9c0 1 .5 2 2 2h1"/>',
 check:'<path d="m4 12 5 5L20 6"/>',

 new:'<path d="M12 4v16M4 12h16"/>',
 book:'<path d="M12 6c-3-2-6-2.5-10-1v14c4-1.6 7-1 10 1 3-2 6-2.6 10-1V5c-4-1.5-7-1-10 1v14"/>',
 gear:'<path d="m9.5 2-.8 2.4-2 .9-2.2-.7-2 3.6L4.1 10v3.7l-1.6 1.8 2 3.7 2.2-.6 2 1 .8 2.4h5l.8-2.4 2-1 2.2.6 2-3.7-1.6-1.8V10l1.6-1.8-2-3.6-2.2.7-2-.9-.8-2.4z"/><circle cx="12" cy="12" r="3.5"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16.5 9.5l5 5m0-5-5 5"/>',
 shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3M3 18h2c2 0 3.5-1.5 5-3.5M14 9c1.2-2 2.5-3 4-3h3m-3-3 3 3-3 3m0 6 3 3-3 3"/>',
 play:'<path fill="currentColor" stroke="none" d="M6 4.6Q6 2.9 7.6 3.8l12.2 7.3q1.5.9 0 1.8L7.6 20.2Q6 21.1 6 19.4Z"/>',
 people:'<circle cx="9" cy="7" r="3.6"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1zM16 4a3.5 3.5 0 0 1 0 6.5m2 3.5a6 5 0 0 1 4 5v1h-3"/>',
 clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.8 2.5"/>',
 close:'<path d="m5 5 14 14m0-14L5 19"/>',
 log:'<path d="M3 11a9 9 0 1 1 2.5 7.2M3 5v6h6m3-4v5l3 2"/>',
 pause:'<path d="M6 4h3.5v16H6zM14.5 4H18v16h-3.5z" fill="currentColor" stroke="none"/>',
 bulb:'<path d="M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8ZM10 21h4"/>',
 flag:'<path d="M5 22V3c6-4 8 4 15 0v11c-8 4-10-4-15 0"/>',
 eye:'<path d="M2 12Q12 -3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3.3"/>',
 unknown:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/>'
};
export const icon=n=>`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">${paths[n]||''}</svg>`;
export const shield=s=>`<svg viewBox="0 0 30 35" aria-hidden="true"><path d="M2 5Q8 5 15 2Q22 5 28 5V17Q27 26 15 33Q3 26 2 17Z" fill="${s?'#3775bd':'#cd453e'}" stroke="#fdd991" stroke-width="1.5"/><path d="M15 4L26 6V17Q25 25 15 31" fill="#121121" opacity=".27"/><path d="m8 12 4 3 3-5 3 5 4-3-2 8H10zm2 10h10" stroke="#ffe0a2" stroke-width="1" fill="#ffe0a2"/></svg>`;
