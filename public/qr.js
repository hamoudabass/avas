// QR version 1-L, mode octets, masque 0. Identifiant ASCII de 16 caractères.
export function matrix(id){
  if(!/^[0-9A-F]{16}$/.test(id)) throw Error("Code incorrect")
  const bits=(value,n)=>value.toString(2).padStart(n,'0')
  const data=('0100'+bits(16,8)+[...id].map(c=>bits(c.charCodeAt(),8)).join('')+'0000')
    .match(/.{8}/g).map(b=>parseInt(b,2))
  data.push(236)
  function multiply(a,b){
    let v=0
    while(b){
      if(b&1)v^=a
      a=(a<<1)^(a&128?285:0)
      b>>=1
    }
    return v
  }
  const ecc=Array(7).fill(0)
  for(const byte of data){
    const lead=byte^ecc.shift()
    ecc.push(0)
    ;[127,122,154,164,11,68,117].forEach((n,i)=>ecc[i]^=multiply(lead,n))
  }
  const stream=data.concat(ecc).map(n=>bits(n,8)).join('')
  const m=Array.from({length:21},()=>Array(21).fill(null))
  for(let i=0;i<21;i++)m[6][i]=m[i][6]=1-i%2
  for(const [x,y] of [[3,3],[17,3],[3,17]]){
    for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
      const r=Math.max(Math.abs(i),Math.abs(j))
      if(m[y+j]?.[x+i]!==undefined)m[y+j][x+i]=+(r===3||r<=1)
    }
  }
  for(let i=0;i<15;i++){
    const v=(0x77c4>>i)&1
    if(i<8)m[i<6?i:i+1][8]=v
    else m[8][i===8?7:14-i]=v
    if(i<8)m[8][20-i]=v
    else m[i+6][8]=v
  }
  m[13][8]=1
  let pos=0,up=true
  for(let x=20;x>0;x-=2){
    if(x===6)x--
    for(let k=0;k<21;k++){
      const y=up?20-k:k
      for(const j of [x,x-1])if(m[y][j]===null)m[y][j]=Number(stream[pos++])^+((j+y)%2===0)
    }
    up=!up
  }
  return m
}
export function drawQR(canvas,id){
  const ctx=canvas.getContext('2d')
  canvas.width=canvas.height=290
  ctx.fillStyle='white'
  ctx.fillRect(0,0,290,290)
  ctx.fillStyle='black'
  matrix(id).forEach((row,y)=>row.forEach((v,x)=>{if(v)ctx.fillRect(40+x*10,40+y*10,10,10)}))
}
