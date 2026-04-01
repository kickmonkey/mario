/*============================================================
 *  SUPER MARIO STYLE PLATFORMER
 *  A browser-based tribute to classic 8-bit platformers
 *  Built with vanilla HTML5 Canvas + Web Audio API
 *============================================================*/

(function () {
'use strict';

// ==================== CONSTANTS ====================
const T = 16;               // tile size in pixels
const W = 256;              // canvas width  (NES resolution)
const H = 240;              // canvas height
const COLS = 224;           // level width in tiles
const ROWS = 15;            // level height in tiles
const SKY = '#6888ff';      // sky colour

// Physics (tuned per-frame at 60 fps)
const GRAVITY_A  = 0.15;    // gravity while holding jump
const GRAVITY_B  = 0.50;    // gravity after releasing / at peak
const JUMP_FORCE = -4.8;    // initial jump velocity
const RUN_JUMP   = -5.3;    // jump velocity when running fast
const MAX_FALL   = 5.5;
const WALK_ACC   = 0.055;
const WALK_DEC   = 0.10;
const WALK_MAX   = 1.1;
const RUN_ACC    = 0.065;
const RUN_MAX    = 1.9;
const SKID_DEC   = 0.18;
const STOMP_VY   = -4.0;
const ENEMY_SPD  = 0.5;

// Tile types
const AIR = 0, GROUND = 1, BRICK = 2, QBLOCK = 3, USED = 4;
const PIPE_TL = 5, PIPE_TR = 6, PIPE_BL = 7, PIPE_BR = 8;
const BLOCK = 9, FLAG_TOP = 10, FLAG_POLE = 11, FLAG_BASE = 12;

// ==================== CANVAS ====================
const canvas = document.getElementById('game');
const ctx    = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

function resizeCanvas () {
  const s = Math.min(window.innerWidth / W, (window.innerHeight - 40) / H);
  const scale = Math.max(1, Math.floor(s));
  canvas.style.width  = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ==================== SPRITE SYSTEM ====================
// Create a tiny offscreen canvas from a hex-digit string + palette array.
// '0' = transparent; '1'–'f' index into palette.
function mkSpr (w, h, pal, data) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cx = c.getContext('2d');
  for (let i = 0; i < data.length; i++) {
    const ci = parseInt(data[i], 16);
    if (ci === 0 || !pal[ci]) continue;
    cx.fillStyle = pal[ci];
    cx.fillRect(i % w, (i / w) | 0, 1, 1);
  }
  return c;
}

// Flip a sprite canvas horizontally
function flipH (src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const cx = c.getContext('2d');
  cx.translate(c.width, 0);
  cx.scale(-1, 1);
  cx.drawImage(src, 0, 0);
  return c;
}

// All sprites stored here after init
const spr = {};

function initSprites () {
  // --- Mario palette: 1=red, 2=brown, 3=skin, 4=blue(overalls) ---
  const MP = { 1:'#e03030', 2:'#8c4800', 3:'#f8b870', 4:'#2038a8' };

  // Small Mario – standing (16×16)
  spr.mStand = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0003111111130000'+
    '0033111111133000'+
    '0033112111133000'+
    '0003222222230000'+
    '0000222222200000'+
    '0000022022200000'+
    '0000222022200000'+
    '0002220002220000'+
    '0000000000000000');

  // Walk frame 1 (right leg forward)
  spr.mWalk1 = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0003111111130000'+
    '0033111111133000'+
    '0033112111133000'+
    '0003222222230000'+
    '0000222222200000'+
    '0000022222000000'+
    '0000002202200000'+
    '0000022022200000'+
    '0000222002200000');

  // Walk frame 2 (transition)
  spr.mWalk2 = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0003111111130000'+
    '0033111111133000'+
    '0033112111133000'+
    '0003222222230000'+
    '0000222222200000'+
    '0000222022200000'+
    '0002220022000000'+
    '0002200000000000'+
    '0000000000000000');

  // Walk frame 3 (left leg forward)
  spr.mWalk3 = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0003111111130000'+
    '0033111111133000'+
    '0033112111133000'+
    '0003222222230000'+
    '0000222222200000'+
    '0000022220000000'+
    '0002200220000000'+
    '0000000222000000'+
    '0000002220000000');

  // Jump
  spr.mJump = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0030111111030000'+
    '0331111111330000'+
    '0331121111330000'+
    '0033222222300000'+
    '0003222222300000'+
    '0000222222200000'+
    '0000112211200000'+
    '0000222222000000'+
    '0002200022000000'+
    '0000000000000000');

  // Skid (braking)
  spr.mSkid = mkSpr(16,16, MP,
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0003111111130000'+
    '0033111111133000'+
    '0033112111133000'+
    '0003222222230000'+
    '0000222222200000'+
    '0002200222000000'+
    '0022000022200000'+
    '0022000002200000'+
    '0000000000000000');

  // Die
  spr.mDie = mkSpr(16,16, MP,
    '0000000000000000'+
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002323333332000'+
    '0000233333200000'+
    '0000111111100000'+
    '0031111111130000'+
    '0331111111133000'+
    '0330222222033000'+
    '0003222222300000'+
    '0000222222200000'+
    '0002220022200000'+
    '0022200002220000'+
    '0000000000000000');

  // Crouch
  spr.mCrouch = mkSpr(16,16, MP,
    '0000000000000000'+
    '0000000000000000'+
    '0000000000000000'+
    '0000000000000000'+
    '0000011111000000'+
    '0000111111100000'+
    '0000222332300000'+
    '0002323333230000'+
    '0002322333332000'+
    '0000223333000000'+
    '0000111111100000'+
    '0033111111133000'+
    '0033222222233000'+
    '0000222222200000'+
    '0002220002220000'+
    '0000000000000000');

  // Pre-flip all Mario sprites for leftward facing
  spr.mStandL = flipH(spr.mStand);
  spr.mWalk1L = flipH(spr.mWalk1);
  spr.mWalk2L = flipH(spr.mWalk2);
  spr.mWalk3L = flipH(spr.mWalk3);
  spr.mJumpL  = flipH(spr.mJump);
  spr.mSkidL  = flipH(spr.mSkid);
  spr.mCrouchL = flipH(spr.mCrouch);

  // --- Goomba palette: 1=dark brown, 2=tan, 3=black ---
  const GP = { 1:'#c06020', 2:'#f0b088', 3:'#000000' };

  spr.gWalk1 = mkSpr(16,16, GP,
    '0000011111000000'+
    '0000111111100000'+
    '0001111111110000'+
    '0011311113110000'+
    '0111311113111000'+
    '0111111111111000'+
    '0111222222111000'+
    '0011222222110000'+
    '0001111111110000'+
    '0000111111100000'+
    '0001111111110000'+
    '0011111111111000'+
    '0011100001110000'+
    '0111000000111000'+
    '0110000000011000'+
    '0000000000000000');

  spr.gWalk2 = mkSpr(16,16, GP,
    '0000011111000000'+
    '0000111111100000'+
    '0001111111110000'+
    '0011311113110000'+
    '0111311113111000'+
    '0111111111111000'+
    '0111222222111000'+
    '0011222222110000'+
    '0001111111110000'+
    '0000111111100000'+
    '0001111111110000'+
    '0011111111111000'+
    '0011100001110000'+
    '0011100001110000'+
    '0111000000111000'+
    '0000000000000000');

  spr.gSquish = mkSpr(16,8, GP,
    '0001111111110000'+
    '0011311113110000'+
    '0111111111111000'+
    '0111222222111000'+
    '0001111111110000'+
    '0011111111111000'+
    '0011100001110000'+
    '0000000000000000');

  // --- Koopa palette: 1=green, 2=yellow, 3=skin, 4=white ---
  const KP = { 1:'#20a020', 2:'#f8d830', 3:'#f8b870', 4:'#ffffff' };

  spr.kWalk1 = mkSpr(16,24, KP,
    '0000001111000000'+
    '0000011111100000'+
    '0000111111110000'+
    '0000134113410000'+
    '0000134413440000'+
    '0000133333340000'+
    '0000013333300000'+
    '0001111111000000'+
    '0011111111100000'+
    '0111111111110000'+
    '0111122211110000'+
    '0111122211110000'+
    '0111111111110000'+
    '0011111111110000'+
    '0001111111100000'+
    '0000111111000000'+
    '0000111111000000'+
    '0000111110000000'+
    '0000111100000000'+
    '0000011100000000'+
    '0000033000000000'+
    '0000333300000000'+
    '0000333300000000'+
    '0000000000000000');

  spr.kWalk2 = mkSpr(16,24, KP,
    '0000001111000000'+
    '0000011111100000'+
    '0000111111110000'+
    '0000134113410000'+
    '0000134413440000'+
    '0000133333340000'+
    '0000013333300000'+
    '0001111111000000'+
    '0011111111100000'+
    '0111111111110000'+
    '0111122211110000'+
    '0111122211110000'+
    '0111111111110000'+
    '0011111111110000'+
    '0001111111100000'+
    '0000111111000000'+
    '0000011111000000'+
    '0000001111000000'+
    '0000000111000000'+
    '0000000011000000'+
    '0000000033000000'+
    '0000000333300000'+
    '0000003333000000'+
    '0000000000000000');

  spr.kShell = mkSpr(16,16, KP,
    '0000000000000000'+
    '0000000000000000'+
    '0000011111000000'+
    '0001111111110000'+
    '0011111111111000'+
    '0111122211111000'+
    '0111122211111000'+
    '0111111111111000'+
    '0111111111111000'+
    '0011111111111000'+
    '0011222222210000'+
    '0001222222210000'+
    '0000122222100000'+
    '0000011111000000'+
    '0000000000000000'+
    '0000000000000000');

  spr.kWalk1L = flipH(spr.kWalk1);
  spr.kWalk2L = flipH(spr.kWalk2);
  spr.kShellL = flipH(spr.kShell);

  // --- Tiles (procedurally drawn) ---
  spr.ground   = makeTile('#c84c0c','#e09050','#a03000', 'ground');
  spr.brick    = makeTile('#c84c0c','#e09050','#a03000', 'brick');
  spr.qblock1  = makeTile('#f8b800','#e09000','#a06000', 'qblock');
  spr.qblock2  = makeTile('#d89800','#c08000','#906000', 'qblock');
  spr.usedBlk  = makeTile('#886050','#705040','#503020', 'used');
  spr.stairBlk = makeTile('#c84c0c','#e09050','#a03000', 'stair');

  // Pipes
  spr.pipeTL = makePipePart('tl');
  spr.pipeTR = makePipePart('tr');
  spr.pipeBL = makePipePart('bl');
  spr.pipeBR = makePipePart('br');

  // Flagpole parts
  spr.flagTop  = makeFlagTop();
  spr.flagPole = makeFlagPole();
  spr.flagBase = makeFlagBase();
  spr.flag     = makeFlag();

  // Coin animation frames
  const CP = { 1:'#f8b800', 2:'#e09000', 3:'#ffffff' };
  spr.coin1 = mkSpr(8,14, CP,
    '00111100'+
    '01111110'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '11233211'+
    '01111110'+
    '00111100');
  spr.coin2 = mkSpr(4,14, CP,
    '0110'+
    '1111'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1231'+
    '1111'+
    '0110');
  spr.coin3 = mkSpr(2,14, CP,
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11'+
    '11');

  // --- Big Mario sprites (16×32) with blue overalls ---
  // Character pushed to bottom of canvas so feet align with hitbox.
  // bigTop = 23 rows (r0-r22), bottom = 9 rows (r23-r31).
  // Feet at row 27; draw with offset sy + h - 28.
  const bigPad = '0000000000000000';
  const bigTop =
    bigPad+bigPad+bigPad+bigPad+bigPad+  // r0-4  padding
    '0000011111000000'+  // r5  cap
    '0000111111100000'+  // r6  cap
    '0001111111110000'+  // r7  cap brim
    '0000222332200000'+  // r8  hair
    '0002323333230000'+  // r9  face
    '0002322333332000'+  // r10 face
    '0000223333000000'+  // r11 chin
    '0000111111100000'+  // r12 shirt
    '0001111311110000'+  // r13 shirt
    '0031111311113000'+  // r14 arms
    '0331111111113300'+  // r15 arms
    '0033114441133000'+  // r16 belt
    '0003444444430000'+  // r17 overalls
    '0000444141400000'+  // r18 buttons
    '0000444141400000'+  // r19 buttons
    '0000444444400000'+  // r20 overalls
    '0000444444400000'+  // r21 overalls
    '0000444444400000';  // r22 overalls

  spr.bStand = mkSpr(16,32, MP, bigTop+
    '0000444044400000'+  // r23 legs split
    '0000440000440000'+  // r24 legs
    '0000440000440000'+  // r25 legs
    '0002220000222000'+  // r26 shoes
    '0002220000222000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bWalk1 = mkSpr(16,32, MP, bigTop+
    '0000044444000000'+  // r23
    '0000004404400000'+  // r24
    '0000044044400000'+  // r25
    '0000222022200000'+  // r26 shoes
    '0002220002200000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bWalk2 = mkSpr(16,32, MP, bigTop+
    '0000444444400000'+  // r23 legs together
    '0000444044400000'+  // r24
    '0002220022200000'+  // r25 shoes
    '0002200002200000'+  // r26
    '0002200002200000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bWalk3 = mkSpr(16,32, MP, bigTop+
    '0000044440000000'+  // r23
    '0004400440000000'+  // r24
    '0002200440000000'+  // r25
    '0002200222000000'+  // r26 shoes
    '0000000222000000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bJump = mkSpr(16,32, MP,
    bigPad+bigPad+bigPad+bigPad+bigPad+  // r0-4
    '0000011111000000'+  // r5
    '0000111111100000'+  // r6
    '0001111111110000'+  // r7
    '0000222332200000'+  // r8
    '0002323333230000'+  // r9
    '0002322333332000'+  // r10
    '0000223333000000'+  // r11
    '0030111111030000'+  // r12 arm up
    '0331111111133000'+  // r13
    '0331111311133000'+  // r14
    '0033114441133000'+  // r15
    '0003444444430000'+  // r16
    '0000444141400000'+  // r17
    '0000444444400000'+  // r18
    '0000444444400000'+  // r19
    '0000444444400000'+  // r20
    '0000444444400000'+  // r21
    '0000444444400000'+  // r22
    '0000044440000000'+  // r23 legs
    '0000044440000000'+  // r24
    '0000222222000000'+  // r25 feet
    '0002220022200000'+  // r26 shoes
    '0002200002200000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bCrouch = mkSpr(16,32, MP,
    bigPad+bigPad+bigPad+bigPad+bigPad+  // r0-4
    bigPad+bigPad+bigPad+bigPad+bigPad+bigPad+  // r5-10  (11 pad total)
    '0000011111000000'+  // r11 cap
    '0000111111100000'+  // r12
    '0001111111110000'+  // r13
    '0000222332200000'+  // r14
    '0002323333230000'+  // r15
    '0002322333332000'+  // r16
    '0000223333000000'+  // r17
    '0000111111100000'+  // r18 shirt
    '0031111311113000'+  // r19 arms
    '0033114441133000'+  // r20 belt
    '0003444444430000'+  // r21 overalls
    '0000444444400000'+  // r22
    '0000444444400000'+  // r23
    '0000444044400000'+  // r24 legs
    '0000440000440000'+  // r25
    '0002220000222000'+  // r26 shoes
    '0002220000222000'+  // r27 shoes
    bigPad+bigPad+bigPad+bigPad);

  spr.bStandL  = flipH(spr.bStand);
  spr.bWalk1L  = flipH(spr.bWalk1);
  spr.bWalk2L  = flipH(spr.bWalk2);
  spr.bWalk3L  = flipH(spr.bWalk3);
  spr.bJumpL   = flipH(spr.bJump);
  spr.bCrouchL = flipH(spr.bCrouch);

  // Mushroom power-up
  const MSP = {1:'#e03030', 2:'#ffffff', 3:'#f0b088'};
  spr.mushroom = mkSpr(16,16, MSP,
    '0000011111000000'+
    '0001112112110000'+
    '0011222222211000'+
    '0112222222221100'+
    '1121122221121110'+
    '1222112221122210'+
    '1222222222222210'+
    '0122222222221100'+
    '0011111111111000'+
    '0000333333300000'+
    '0000333333300000'+
    '0003333333330000'+
    '0003333333330000'+
    '0000333333300000'+
    '0000033333000000'+
    '0000000000000000');
}

// --- Tile drawing helpers ---
function makeTile (c1, c2, c3, type) {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  if (type === 'ground') {
    x.fillStyle = c1; x.fillRect(0,0,T,T);
    x.fillStyle = c2; x.fillRect(1,1,T-2,T-2);
    x.fillStyle = c3; x.fillRect(0,0,T,2);
    x.fillStyle = c1;
    x.fillRect(0,0,T,1);
    x.fillRect(2,4,12,1);
    x.fillRect(6,8,4,1);
  } else if (type === 'brick') {
    x.fillStyle = c3; x.fillRect(0,0,T,T);
    x.fillStyle = c1; x.fillRect(1,1,6,6); x.fillRect(9,1,6,6);
    x.fillRect(5,9,6,5);
    x.fillStyle = c2;
    x.fillRect(2,2,4,4); x.fillRect(10,2,4,4);
    x.fillRect(6,10,4,3);
    // mortar lines
    x.fillStyle = '#d8c098';
    x.fillRect(0,0,T,1); x.fillRect(0,7,T,1); x.fillRect(0,14,T,1);
    x.fillRect(0,0,1,T); x.fillRect(7,0,2,8); x.fillRect(3,7,2,8);
    x.fillRect(11,7,2,8);
  } else if (type === 'qblock') {
    x.fillStyle = c3; x.fillRect(0,0,T,T);
    x.fillStyle = c1; x.fillRect(1,1,14,14);
    x.fillStyle = c2; x.fillRect(2,2,12,12);
    // Question mark
    x.fillStyle = '#fff';
    x.fillRect(6,3,4,2);
    x.fillRect(9,4,2,3);
    x.fillRect(7,6,3,2);
    x.fillRect(7,8,2,2);
    x.fillRect(7,11,2,2);
    // Border highlights
    x.fillStyle = c1; x.fillRect(1,1,14,1); x.fillRect(1,1,1,14);
    x.fillStyle = c3; x.fillRect(1,14,14,1); x.fillRect(14,1,1,14);
  } else if (type === 'used') {
    x.fillStyle = c3; x.fillRect(0,0,T,T);
    x.fillStyle = c1; x.fillRect(1,1,14,14);
    x.fillStyle = c2; x.fillRect(2,2,12,12);
    x.fillStyle = c1; x.fillRect(1,1,14,1); x.fillRect(1,1,1,14);
    x.fillStyle = c3; x.fillRect(1,14,14,1); x.fillRect(14,1,1,14);
  } else if (type === 'stair') {
    x.fillStyle = c3; x.fillRect(0,0,T,T);
    x.fillStyle = c1; x.fillRect(0,0,T,T);
    x.fillStyle = c2; x.fillRect(1,1,14,14);
    x.fillStyle = c1; x.fillRect(1,1,14,1); x.fillRect(1,1,1,14);
    x.fillStyle = c3; x.fillRect(1,14,14,1); x.fillRect(14,1,1,14);
  }
  return c;
}

function makePipePart (pos) {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  const G1 = '#00b800', G2 = '#00e800', G3 = '#006800';
  if (pos === 'tl') {
    x.fillStyle = G3; x.fillRect(0,0,T,T);
    x.fillStyle = G1; x.fillRect(0,0,T,4);
    x.fillStyle = G2; x.fillRect(1,1,T-3,2);
    x.fillStyle = G1; x.fillRect(2,4,T-4,T-4);
    x.fillStyle = G2; x.fillRect(3,5,T-6,T-6);
    x.fillStyle = G3; x.fillRect(0,0,2,T); x.fillRect(0,0,T,2);
  } else if (pos === 'tr') {
    x.fillStyle = G3; x.fillRect(0,0,T,T);
    x.fillStyle = G1; x.fillRect(0,0,T,4);
    x.fillStyle = G2; x.fillRect(2,1,T-3,2);
    x.fillStyle = G1; x.fillRect(2,4,T-4,T-4);
    x.fillStyle = G2; x.fillRect(3,5,T-7,T-6);
    x.fillStyle = G3; x.fillRect(T-2,0,2,T); x.fillRect(0,0,T,2);
  } else if (pos === 'bl') {
    x.fillStyle = G1; x.fillRect(0,0,T,T);
    x.fillStyle = G2; x.fillRect(3,0,T-6,T);
    x.fillStyle = G3; x.fillRect(2,0,1,T);
  } else if (pos === 'br') {
    x.fillStyle = G1; x.fillRect(0,0,T,T);
    x.fillStyle = G2; x.fillRect(3,0,T-7,T);
    x.fillStyle = G3; x.fillRect(T-3,0,1,T);
  }
  return c;
}

function makeFlagTop () {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  x.fillStyle = '#60d850';
  x.fillRect(7,0,3,3);
  x.fillStyle = '#888';
  x.fillRect(8,3,1,T-3);
  return c;
}
function makeFlagPole () {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  x.fillStyle = '#888';
  x.fillRect(8,0,1,T);
  return c;
}
function makeFlagBase () {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  x.fillStyle = '#888';
  x.fillRect(8,0,1,T-4);
  x.fillStyle = '#60d850';
  x.fillRect(5,T-6,7,6);
  return c;
}
function makeFlag () {
  const c = document.createElement('canvas');
  c.width = T; c.height = T;
  const x = c.getContext('2d');
  x.fillStyle = '#e03030';
  x.beginPath();
  x.moveTo(0,0); x.lineTo(T-6,T/2-2); x.lineTo(0,T-4);
  x.closePath(); x.fill();
  return c;
}

// ==================== SOUND SYSTEM ====================
let audioCtx = null;

function ensureAudio () {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playTone (freq, endFreq, dur, type, vol) {
  if (!audioCtx) return;
  const t  = audioCtx.currentTime;
  const o  = audioCtx.createOscillator();
  const g  = audioCtx.createGain();
  o.type   = type || 'square';
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.linearRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(vol || 0.08, t);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t); o.stop(t + dur);
}

function sfx (name) {
  ensureAudio();
  const t = audioCtx.currentTime;
  switch (name) {
    case 'jump':
      playTone(500, 800, 0.15, 'square', 0.07);
      break;
    case 'coin':
      playTone(988, 988, 0.06, 'square', 0.06);
      setTimeout(() => playTone(1319, 1319, 0.12, 'square', 0.06), 60);
      break;
    case 'bump':
      playTone(260, 120, 0.12, 'triangle', 0.1);
      break;
    case 'stomp':
      playTone(400, 150, 0.08, 'square', 0.08);
      break;
    case 'break':
      playTone(300, 80, 0.15, 'sawtooth', 0.06);
      break;
    case 'powerup':
      [523,659,784,1047].forEach((f,i) => {
        setTimeout(() => playTone(f,f,0.1,'square',0.06), i*80);
      });
      break;
    case 'die': {
      playTone(800, 200, 0.8, 'square', 0.08);
      break;
    }
    case 'flagpole': {
      const notes = [523,587,659,698,784,880,988,1047];
      notes.forEach((f,i) => {
        setTimeout(() => playTone(f,f,0.08,'square',0.06), i*60);
      });
      break;
    }
    case 'gameover':
      playTone(392,200,0.5,'square',0.06);
      setTimeout(() => playTone(330,180,0.5,'square',0.06), 400);
      setTimeout(() => playTone(262,100,0.8,'square',0.06), 800);
      break;
  }
}

// ==================== INPUT ====================
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function kLeft  () { return keys.ArrowLeft; }
function kRight () { return keys.ArrowRight; }
function kDown  () { return keys.ArrowDown; }
function kJump  () { return keys.KeyZ || keys.Space; }
function kRun   () { return keys.KeyX || keys.ShiftLeft || keys.ShiftRight; }
function kStart () { return keys.Enter; }

// ==================== GAME STATE ====================
let state = 'title';   // title | worldStart | playing | dying | gameOver | levelComplete
let score = 0, coins = 0, lives = 3, time = 400;
let stateTimer = 0;     // frames in current state
let frame = 0;          // global frame counter

// Camera
let cam = { x: 0 };

// Tile map
let tiles = [];

// Entities
let player = null;
let enemies = [];
let items = [];       // floating coins, score popups
let particles = [];   // brick debris
let flagObj = null;    // flag on the flagpole
let mushrooms = [];
const mushroomBlocks = new Set();

// Decorations (clouds, hills, bushes)
const decoCloud = [];
const decoHill  = [];
const decoBush  = [];

// ==================== LEVEL BUILDER ====================
function buildLevel () {
  // Allocate tile map
  tiles = [];
  for (let r = 0; r < ROWS; r++) tiles[r] = new Array(COLS).fill(AIR);

  // Helpers
  function ground (c1, c2) {
    for (let c = c1; c <= c2; c++) { tiles[13][c] = GROUND; tiles[14][c] = GROUND; }
  }
  function qblock (c, r)  { tiles[r][c] = QBLOCK; }
  function brick  (c, r)  { tiles[r][c] = BRICK; }
  function blk    (c, r)  { tiles[r][c] = BLOCK; }
  function pipe   (col, height) {
    const topR = 13 - height;
    tiles[topR][col] = PIPE_TL;    tiles[topR][col+1] = PIPE_TR;
    for (let r = topR+1; r < 13; r++) { tiles[r][col] = PIPE_BL; tiles[r][col+1] = PIPE_BR; }
  }
  function stairs (startCol, maxH, dir) {
    for (let i = 0; i < maxH; i++) {
      const col = dir > 0 ? startCol + i : startCol - i;
      for (let j = 0; j <= i; j++) blk(col, 12 - j);
    }
  }

  // ---------- Ground segments ----------
  ground(0, 68);
  ground(71, 85);
  ground(89, 152);
  ground(155, 220);

  // ---------- Pipes ----------
  pipe(28, 2);
  pipe(38, 3);
  pipe(46, 4);
  pipe(57, 4);
  pipe(163, 2);
  pipe(179, 2);

  // ---------- Blocks – first area ----------
  qblock(16, 9);
  brick(20, 9);  qblock(21, 9);  brick(22, 9);  qblock(23, 9);  brick(24, 9);
  qblock(22, 5);

  // ---------- Blocks – mid area ----------
  brick(77, 9);   qblock(78, 9);  brick(79, 9);
  for (let c = 80; c <= 87; c++) brick(c, 5);
  brick(91, 5);  brick(92, 5);  brick(93, 5);
  qblock(94, 9);
  brick(100, 9);  brick(101, 9);
  qblock(106, 5); qblock(109, 5); qblock(112, 5);
  brick(118, 9);
  qblock(121, 5); brick(122, 5); brick(123, 5);
  brick(128, 5);  qblock(129, 5); qblock(130, 5); brick(131, 5);
  brick(129, 9);  brick(130, 9);
  qblock(170, 9);
  brick(168, 9);  brick(169, 9);  brick(171, 9);

  // ---------- Staircases ----------
  stairs(134, 4, 1);
  stairs(143, 4, -1);
  stairs(148, 4, 1);
  stairs(157, 4, -1);
  stairs(181, 9, 1);

  // ---------- Flagpole ----------
  const fCol = 198;
  tiles[3][fCol]  = FLAG_TOP;
  for (let r = 4; r < 12; r++) tiles[r][fCol] = FLAG_POLE;
  tiles[12][fCol] = FLAG_BASE;

  // ---------- Castle (decorative blocks) ----------
  const cx = 202;
  for (let r = 7; r <= 12; r++) for (let c = cx; c < cx+5; c++) blk(c, r);
  // Castle door (clear middle bottom)
  tiles[11][cx+2] = AIR;
  tiles[12][cx+2] = AIR;
  // Battlements
  blk(cx, 6); blk(cx+2, 5); blk(cx+4, 6);
  blk(cx+1, 6); blk(cx+3, 6);
  blk(cx+2, 6);

  // ---------- Enemies ----------
  enemies = [];
  function addGoomba (tx) {
    enemies.push({ type:'goomba', x: tx*T, y: 12*T-1, vx:-ENEMY_SPD, vy:0,
      w:T, h:T, alive:true, active:false, squishTimer:0, anim:0 });
  }
  function addKoopa (tx) {
    enemies.push({ type:'koopa', x: tx*T, y: 11*T-1, vx:-ENEMY_SPD, vy:0,
      w:T, h:24, alive:true, active:false, shell:false, shellVx:0, anim:0 });
  }
  addGoomba(22);  addGoomba(40);
  addGoomba(51);  addGoomba(52.5);
  addGoomba(80);
  addGoomba(97);  addGoomba(98.5);
  addKoopa(107);
  addGoomba(114); addGoomba(115.5);
  addGoomba(124); addGoomba(125.5);
  addGoomba(128); addGoomba(129.5);
  addGoomba(174); addGoomba(175.5);

  // ---------- Mushroom power blocks ----------
  mushroomBlocks.clear();
  mushrooms = [];
  mushroomBlocks.add('16,9');
  mushroomBlocks.add('22,5');
  mushroomBlocks.add('109,5');
  mushroomBlocks.add('170,9');

  // ---------- Background decorations ----------
  buildDecorations();

  // ---------- Flag object ----------
  flagObj = { y: 3 * T + 8, landed: false };

  // ---------- Player ----------
  player = {
    x: 3*T, y: 11*T,
    vx: 0, vy: 0,
    w: 12, h: 16,
    dir: 1,
    onGround: false,
    jumping: false,
    jumpHeld: false,
    dead: false,
    crouching: false,
    big: false,
    powering: null,
    powerTimer: 0,
    anim: 0,
    finishWalk: false,
    invuln: 0,
  };
}

function buildDecorations () {
  decoCloud.length = 0;
  decoHill.length = 0;
  decoBush.length = 0;

  // Repeating pattern every 48 columns (similar to original)
  for (let base = 0; base < COLS; base += 48) {
    decoCloud.push({ x:(base+8)*T,  y:2*T, w:3 });
    decoCloud.push({ x:(base+19)*T, y:1*T, w:1 });
    decoCloud.push({ x:(base+36)*T, y:3*T, w:2 });
    decoHill.push({ x:(base+0)*T,  w:5 });
    decoHill.push({ x:(base+16)*T, w:3 });
    decoBush.push({ x:(base+11)*T, w:3 });
    decoBush.push({ x:(base+23)*T, w:1 });
    decoBush.push({ x:(base+41)*T, w:2 });
  }
}

// ==================== TILE HELPERS ====================
function tileAt (c, r) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return AIR;
  return tiles[r][c];
}
function isSolid (c, r) {
  const t = tileAt(c, r);
  return t === GROUND || t === BRICK || t === QBLOCK || t === USED ||
         t === PIPE_TL || t === PIPE_TR || t === PIPE_BL || t === PIPE_BR ||
         t === BLOCK || t === FLAG_BASE;
}

// ==================== COLLISION ====================
// Resolve entity vs. tile-map collisions.
// Returns an object indicating which sides were hit.
function resolveHorizontal (e) {
  let hit = false;
  const top    = Math.floor(e.y / T);
  const bottom = Math.floor((e.y + e.h - 1) / T);
  if (e.vx > 0) {
    const col = Math.floor((e.x + e.w) / T);
    for (let r = top; r <= bottom; r++) {
      if (isSolid(col, r)) {
        e.x = col * T - e.w;
        e.vx = 0;
        hit = true;
        break;
      }
    }
  } else if (e.vx < 0) {
    const col = Math.floor(e.x / T);
    for (let r = top; r <= bottom; r++) {
      if (isSolid(col, r)) {
        e.x = (col + 1) * T;
        e.vx = 0;
        hit = true;
        break;
      }
    }
  }
  return hit;
}

function resolveVertical (e) {
  let hitBelow = false, hitAbove = false;
  const left  = Math.floor((e.x + 2) / T);
  const right = Math.floor((e.x + e.w - 3) / T);
  if (e.vy > 0) {
    // Falling – check ground
    const row = Math.floor((e.y + e.h) / T);
    for (let c = left; c <= right; c++) {
      if (isSolid(c, row)) {
        e.y = row * T - e.h;
        e.vy = 0;
        hitBelow = true;
        break;
      }
    }
  } else if (e.vy < 0) {
    // Rising – check ceiling
    const row = Math.floor(e.y / T);
    for (let c = left; c <= right; c++) {
      if (isSolid(c, row)) {
        e.y = (row + 1) * T;
        e.vy = 0;
        hitAbove = true;
        // Notify the tile it was hit from below
        if (e === player) hitBlock(c, row);
        break;
      }
    }
  }
  return { hitBelow, hitAbove };
}

// ==================== BLOCK HIT ====================
// Block bounce animation state
const bouncingBlocks = [];

function hitBlock (col, row) {
  const t = tileAt(col, row);
  if (t === QBLOCK) {
    tiles[row][col] = USED;
    bouncingBlocks.push({ col, row, t: 0, orig: USED });
    if (mushroomBlocks.has(col+','+row) && !player.big) {
      spawnMushroom(col, row);
      sfx('bump');
    } else {
      spawnCoin(col * T + 4, row * T - T);
      score += 200;
      coins++;
      sfx('coin');
    }
  } else if (t === BRICK) {
    for (const en of enemies) {
      if (en.alive && !en.squishTimer &&
          en.x + en.w > col*T && en.x < (col+1)*T &&
          Math.abs(en.y + en.h - row*T) < 4) {
        en.alive = false;
        en.vy = -3;
        score += 100;
      }
    }
    if (player.big) {
      tiles[row][col] = AIR;
      sfx('break');
      score += 50;
      for (let i = 0; i < 4; i++) {
        particles.push({
          x: col*T+(i%2)*8, y: row*T+((i/2)|0)*8,
          vx: (i%2===0?-1.5:1.5)+Math.random()*0.5,
          vy: -3-Math.random()*2, life: 30,
        });
      }
    } else {
      sfx('bump');
      bouncingBlocks.push({ col, row, t: 0, orig: BRICK });
    }
  }
}

function spawnCoin (x, y) {
  items.push({ type:'coin', x, y, vy:-5, life:30, frame:0 });
}
function spawnScore (x, y, pts) {
  items.push({ type:'score', x, y, vy:-1, life:40, text: String(pts) });
}

// ==================== MUSHROOM ====================
function spawnMushroom (col, row) {
  mushrooms.push({
    x: col*T, y: row*T, vx:0, vy:0,
    w: T, h: T, rising: true, riseY: (row-1)*T, active: true,
  });
}
function updateMushrooms () {
  for (const m of mushrooms) {
    if (!m.active) continue;
    if (m.rising) {
      m.y -= 1;
      if (m.y <= m.riseY) { m.y = m.riseY; m.rising = false; m.vx = 1.2; }
      continue;
    }
    const prevVx = m.vx;
    m.x += m.vx;
    m.vy += GRAVITY_B; if (m.vy > MAX_FALL) m.vy = MAX_FALL;
    m.y += m.vy;
    const hit = resolveHorizontal(m);
    if (hit) m.vx = -prevVx;
    resolveVertical(m);
    if (m.y > ROWS*T+T || m.x < cam.x - T*4) m.active = false;
  }
  mushrooms = mushrooms.filter(m => m.active);
}
function checkMushroomCollision () {
  const p = player;
  if (p.dead || p.big || p.powering) return;
  for (const m of mushrooms) {
    if (!m.active || m.rising) continue;
    if (boxOverlap(p, m)) {
      m.active = false;
      score += 1000;
      spawnScore(m.x, m.y, 1000);
      sfx('powerup');
      p.powering = 'grow';
      p.powerTimer = 50;
    }
  }
}

// ==================== PLAYER UPDATE ====================
function updatePlayer () {
  const p = player;
  if (p.dead || p.finishWalk) return;

  // --- Horizontal movement ---
  const maxSpd = kRun() ? RUN_MAX : WALK_MAX;
  const acc    = kRun() ? RUN_ACC : WALK_ACC;

  if (p.big) {
    if (kDown() && p.onGround && !p.crouching) {
      p.crouching = true; p.y += 8; p.h = 20;
    } else if (!kDown() && p.crouching) {
      p.crouching = false; p.y -= 8; p.h = 28;
    }
  } else {
    p.crouching = kDown() && p.onGround;
  }

  if (kRight() && !p.crouching) {
    if (p.vx < 0) {
      p.vx += SKID_DEC;
      if (p.vx > 0) p.vx = 0;
    } else {
      p.vx = Math.min(p.vx + acc, maxSpd);
    }
    p.dir = 1;
  } else if (kLeft() && !p.crouching) {
    if (p.vx > 0) {
      p.vx -= SKID_DEC;
      if (p.vx < 0) p.vx = 0;
    } else {
      p.vx = Math.max(p.vx - acc, -maxSpd);
    }
    p.dir = -1;
  } else {
    // Deceleration
    if (p.vx > 0) { p.vx = Math.max(0, p.vx - WALK_DEC); }
    else if (p.vx < 0) { p.vx = Math.min(0, p.vx + WALK_DEC); }
  }

  // --- Jump ---
  if (kJump() && p.onGround && !p.jumping) {
    const jf = Math.abs(p.vx) > 1.5 ? RUN_JUMP : JUMP_FORCE;
    p.vy = jf;
    p.jumping = true;
    p.jumpHeld = true;
    p.onGround = false;
    sfx('jump');
  }
  if (!kJump()) p.jumpHeld = false;

  // Gravity – lower while holding jump (variable jump height)
  const grav = (p.vy < 0 && p.jumpHeld) ? GRAVITY_A : GRAVITY_B;
  p.vy += grav;
  if (p.vy > MAX_FALL) p.vy = MAX_FALL;

  // --- Apply movement ---
  p.x += p.vx;
  resolveHorizontal(p);
  p.y += p.vy;
  const vRes = resolveVertical(p);
  p.onGround = vRes.hitBelow;
  if (p.onGround) p.jumping = false;

  // Clamp to camera left edge and level bounds
  if (p.x < cam.x) { p.x = cam.x; p.vx = Math.max(0, p.vx); }
  if (p.x < 0) p.x = 0;

  // Fall into pit
  if (p.y > ROWS * T) {
    playerDie();
  }

  // Timer
  if (frame % 24 === 0 && time > 0) time--;
  if (time <= 0 && state === 'playing') playerDie();

  // Flagpole check
  const pCol = Math.floor((p.x + p.w/2) / T);
  const pRow = Math.floor((p.y + p.h/2) / T);
  const ft = tileAt(pCol, pRow);
  if ((ft === FLAG_POLE || ft === FLAG_TOP || ft === FLAG_BASE) && state === 'playing') {
    startFlagpole();
  }

  // Animation counter
  p.anim++;
}

// ==================== ENEMY UPDATE ====================
function updateEnemies () {
  for (const e of enemies) {
    // Activate when near camera
    if (!e.active) {
      if (e.x < cam.x + W + T*4 && e.x > cam.x - T*2) e.active = true;
      else continue;
    }
    if (!e.alive) {
      // Dead enemy falling off screen
      e.vy += GRAVITY_B;
      e.y += e.vy;
      continue;
    }
    if (e.squishTimer > 0) {
      e.squishTimer--;
      if (e.squishTimer <= 0) e.alive = false;
      continue;
    }
    if (e.type === 'koopa' && e.shell) {
      // Shell movement – sync vx for collision detection
      e.vx = e.shellVx;
      e.x += e.vx;
      e.vy += GRAVITY_B;
      if (e.vy > MAX_FALL) e.vy = MAX_FALL;
      e.y += e.vy;
      const shellHit = resolveHorizontal(e);
      if (shellHit) e.shellVx = -e.shellVx;
      const vr = resolveVertical(e);
      if (vr.hitBelow) e.onGround = true;
      // Shell kills other enemies
      if (e.shellVx !== 0) {
        for (const other of enemies) {
          if (other !== e && other.alive && !other.squishTimer) {
            if (boxOverlap(e, other)) {
              other.alive = false;
              other.vy = -3;
              score += 100;
              spawnScore(other.x, other.y, 100);
            }
          }
        }
      }
      e.anim++;
      continue;
    }

    // Normal movement
    const prevVx = e.vx;
    e.x += e.vx;
    e.vy += GRAVITY_B;
    if (e.vy > MAX_FALL) e.vy = MAX_FALL;
    e.y += e.vy;

    // Tile collision
    const wallHit = resolveHorizontal(e);
    if (wallHit) e.vx = -prevVx;
    const vr = resolveVertical(e);
    if (vr.hitBelow) e.onGround = true;

    // Remove if off screen below
    if (e.y > ROWS * T + T) e.alive = false;

    e.anim++;
  }
  // Cleanup truly dead (off-screen or squish finished)
  enemies = enemies.filter(e => e.alive || e.y < ROWS*T + 64);
}

function boxOverlap (a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

// ==================== PLAYER–ENEMY COLLISION ====================
function checkPlayerEnemyCollisions () {
  const p = player;
  if (p.dead || p.invuln > 0) return;

  for (const e of enemies) {
    if (!e.alive || e.squishTimer > 0) continue;
    // For koopa shell: if stationary, kick it
    if (e.type === 'koopa' && e.shell && e.shellVx === 0) {
      if (boxOverlap(p, e)) {
        e.shellVx = p.x < e.x ? 3 : -3;
        p.invuln = 12;
        sfx('stomp');
        score += 100;
        spawnScore(e.x, e.y, 100);
      }
      continue;
    }
    // Moving shell is dangerous from the side
    if (e.type === 'koopa' && e.shell && e.shellVx !== 0) {
      if (boxOverlap(p, e)) {
        if (p.vy > 0 && p.y + p.h - p.vy <= e.y + 8) {
          // Stomp stops the shell
          e.shellVx = 0;
          p.vy = STOMP_VY;
          sfx('stomp');
          score += 100;
        } else {
          playerHit();
        }
      }
      continue;
    }

    if (!boxOverlap(p, e)) continue;

    // Check if stomping
    if (p.vy > 0 && p.y + p.h - p.vy <= e.y + e.h * 0.4) {
      // Stomp!
      if (e.type === 'goomba') {
        e.squishTimer = 30;
        e.vx = 0;
        sfx('stomp');
        score += 100;
        spawnScore(e.x, e.y, 100);
      } else if (e.type === 'koopa') {
        e.shell = true;
        e.shellVx = 0;
        e.h = 16;
        e.y = e.y + 8;
        sfx('stomp');
        score += 100;
        spawnScore(e.x, e.y, 100);
      }
      p.vy = STOMP_VY;
    } else {
      playerHit();
    }
  }
}

// ==================== ITEMS & PARTICLES ====================
function updateItems () {
  for (const it of items) {
    it.y += it.vy;
    if (it.type === 'coin') {
      it.vy += 0.3;
      it.frame++;
    }
    it.life--;
  }
  items = items.filter(i => i.life > 0);
}

function updateParticles () {
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.25;
    p.life--;
  }
  particles = particles.filter(p => p.life > 0);
}

function updateBouncingBlocks () {
  for (let i = bouncingBlocks.length - 1; i >= 0; i--) {
    const b = bouncingBlocks[i];
    b.t++;
    if (b.t >= 8) bouncingBlocks.splice(i, 1);
  }
}

// ==================== CAMERA ====================
function updateCamera () {
  // Camera follows player, scrolling right only
  const target = player.x - 80;
  if (target > cam.x) cam.x = target;
  // Clamp
  cam.x = Math.max(0, Math.min(cam.x, COLS * T - W));
}

// ==================== PLAYER HIT / DEATH ====================
function playerHit () {
  if (player.dead || player.invuln > 0) return;
  if (player.big) {
    player.big = false;
    player.powering = 'shrink';
    player.powerTimer = 50;
    const adj = player.crouching ? 4 : 12;
    if (player.crouching) player.crouching = false;
    player.y += adj;
    player.h = 16;
    player.invuln = 120;
    sfx('bump');
  } else {
    playerDie();
  }
}
function playerDie () {
  if (player.dead) return;
  player.dead = true;
  player.vy = -5;
  player.vx = 0;
  sfx('die');
  state = 'dying';
  stateTimer = 0;
}

// ==================== FLAGPOLE ====================
function startFlagpole () {
  state = 'levelComplete';
  stateTimer = 0;
  player.vx = 0;
  player.vy = 0;
  sfx('flagpole');
  // Calculate height bonus
  const pRow = Math.floor(player.y / T);
  if (pRow <= 4) score += 5000;
  else if (pRow <= 6) score += 2000;
  else if (pRow <= 8) score += 800;
  else if (pRow <= 10) score += 400;
  else score += 100;
}

// ==================== RENDERING ====================
function render () {
  // Clear with sky
  ctx.fillStyle = SKY;
  ctx.fillRect(0, 0, W, H);

  if (state === 'title') { renderTitle(); return; }
  if (state === 'worldStart') { renderWorldStart(); return; }
  if (state === 'gameOver') { renderGameOver(); return; }

  const ox = Math.round(cam.x);  // camera offset in pixels

  renderDecorations(ox);
  renderTiles(ox);
  renderEnemies(ox);
  renderMushrooms(ox);
  renderItems(ox);
  renderParticles(ox);
  renderPlayer(ox);
  renderFlag(ox);
  renderUI();

  if (state === 'levelComplete' && stateTimer > 120) {
    renderCentered('LEVEL CLEAR!', H/2 - 16);
    // Time bonus display
    renderCentered('TIME BONUS: ' + (time * 50), H/2);
  }
}

function renderTitle () {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#e03030';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SUPER MARIO STYLE', W/2, 60);
  ctx.fillText('PLATFORMER', W/2, 78);

  ctx.fillStyle = '#fff';
  ctx.font = '8px monospace';
  if (Math.floor(frame / 30) % 2 === 0) {
    ctx.fillText('PRESS ENTER TO START', W/2, 140);
  }

  ctx.fillStyle = '#aaa';
  ctx.fillText('© 2026 FAN TRIBUTE', W/2, 200);
  ctx.textAlign = 'left';
}

function renderWorldStart () {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('WORLD 1-1', W/2, 100);
  // Draw mini mario
  ctx.drawImage(spr.mStand, W/2 - 24, 120);
  ctx.fillText('x  ' + lives, W/2+2, 132);
  ctx.textAlign = 'left';
}

function renderGameOver () {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GAME OVER', W/2, H/2);
  ctx.textAlign = 'left';
}

// --- Decorations ---
function renderDecorations (ox) {
  // Hills
  for (const h of decoHill) {
    const sx = h.x - ox;
    if (sx > W + 80 || sx + h.w * T < -80) continue;
    const bx = sx, by = 13 * T;
    ctx.fillStyle = '#50a830';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + h.w * T / 2, by - h.w * 12);
    ctx.lineTo(bx + h.w * T, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#60c840';
    ctx.beginPath();
    ctx.moveTo(bx + 4, by);
    ctx.lineTo(bx + h.w * T / 2, by - h.w * 10);
    ctx.lineTo(bx + h.w * T - 4, by);
    ctx.closePath();
    ctx.fill();
  }
  // Bushes
  for (const b of decoBush) {
    const sx = b.x - ox;
    if (sx > W + 48 || sx < -48) continue;
    const bw = b.w * 14;
    ctx.fillStyle = '#50a830';
    drawBush(ctx, sx, 13*T - 10, bw, 12);
    ctx.fillStyle = '#60c840';
    drawBush(ctx, sx+1, 13*T - 9, bw-2, 10);
  }
  // Clouds
  for (const c of decoCloud) {
    const sx = c.x - ox;
    if (sx > W + 64 || sx < -64) continue;
    ctx.fillStyle = '#fff';
    drawCloud(ctx, sx, c.y, c.w);
  }
}

function drawBush (ctx, x, y, w, h) {
  const hw = w/2;
  ctx.beginPath();
  ctx.ellipse(x + hw, y + h/2, hw, h/2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCloud (ctx, x, y, segments) {
  for (let i = 0; i < segments; i++) {
    ctx.beginPath();
    ctx.ellipse(x + i * 12 + 8, y + 6, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(x + segments * 6, y, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --- Tiles ---
function renderTiles (ox) {
  const startCol = Math.max(0, Math.floor(ox / T));
  const endCol   = Math.min(COLS - 1, Math.ceil((ox + W) / T));

  for (let r = 0; r < ROWS; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const t = tiles[r][c];
      if (t === AIR) continue;
      let sx = c * T - ox;
      let sy = r * T;

      // Bounce offset
      let bounceOff = 0;
      for (const b of bouncingBlocks) {
        if (b.col === c && b.row === r) {
          bounceOff = b.t < 4 ? -b.t * 2 : -(8 - b.t) * 2;
        }
      }
      sy += bounceOff;

      let sprite = null;
      switch (t) {
        case GROUND:    sprite = spr.ground; break;
        case BRICK:     sprite = spr.brick; break;
        case QBLOCK:    sprite = (Math.floor(frame/15)%2===0) ? spr.qblock1 : spr.qblock2; break;
        case USED:      sprite = spr.usedBlk; break;
        case BLOCK:     sprite = spr.stairBlk; break;
        case PIPE_TL:   sprite = spr.pipeTL; break;
        case PIPE_TR:   sprite = spr.pipeTR; break;
        case PIPE_BL:   sprite = spr.pipeBL; break;
        case PIPE_BR:   sprite = spr.pipeBR; break;
        case FLAG_TOP:  sprite = spr.flagTop; break;
        case FLAG_POLE: sprite = spr.flagPole; break;
        case FLAG_BASE: sprite = spr.flagBase; break;
      }
      if (sprite) ctx.drawImage(sprite, sx, sy);
    }
  }
}

// --- Player ---
function renderPlayer (ox) {
  const p = player;
  if (p.invuln > 0 && frame % 4 < 2) return;
  const sx = Math.round(p.x - ox);
  const sy = Math.round(p.y);
  let sprite;

  let showBig = p.big;
  if (p.powering) showBig = Math.floor(p.powerTimer / 4) % 2 === 0;

  if (p.dead) {
    ctx.drawImage(spr.mDie, sx - 2, sy);
    return;
  }

  if (showBig) {
    if (p.crouching) {
      sprite = p.dir > 0 ? spr.bCrouch : spr.bCrouchL;
    } else if (!p.onGround) {
      sprite = p.dir > 0 ? spr.bJump : spr.bJumpL;
    } else if (Math.abs(p.vx) > 0.1) {
      const ws = Math.max(3, 8 - Math.floor(Math.abs(p.vx) * 3));
      const f = Math.floor(p.anim / ws) % 3;
      const fr = p.dir > 0
        ? [spr.bWalk1, spr.bWalk2, spr.bWalk3]
        : [spr.bWalk1L, spr.bWalk2L, spr.bWalk3L];
      sprite = fr[f];
    } else {
      sprite = p.dir > 0 ? spr.bStand : spr.bStandL;
    }
    ctx.drawImage(sprite, sx - 2, sy + p.h - 28);
  } else {
    if (p.crouching) {
      sprite = p.dir > 0 ? spr.mCrouch : spr.mCrouchL;
    } else if (!p.onGround) {
      sprite = p.dir > 0 ? spr.mJump : spr.mJumpL;
    } else if (Math.abs(p.vx) > 0.3 &&
               ((p.vx > 0 && kLeft()) || (p.vx < 0 && kRight()))) {
      sprite = p.dir > 0 ? spr.mSkid : spr.mSkidL;
    } else if (Math.abs(p.vx) > 0.1) {
      const f = Math.floor(p.anim / 5) % 3;
      const fr = p.dir > 0
        ? [spr.mWalk1, spr.mWalk2, spr.mWalk3]
        : [spr.mWalk1L, spr.mWalk2L, spr.mWalk3L];
      sprite = fr[f];
    } else {
      sprite = p.dir > 0 ? spr.mStand : spr.mStandL;
    }
    ctx.drawImage(sprite, sx - 2, sy);
  }
}

// --- Enemies ---
function renderEnemies (ox) {
  for (const e of enemies) {
    if (!e.active) continue;
    const sx = Math.round(e.x - ox);
    const sy = Math.round(e.y);
    if (sx < -T || sx > W + T) continue;

    if (e.type === 'goomba') {
      if (e.squishTimer > 0) {
        ctx.drawImage(spr.gSquish, sx, sy + 8);
      } else if (!e.alive) {
        // Falling upside down (flipped)
        ctx.save();
        ctx.translate(sx + 8, sy + 8);
        ctx.scale(1, -1);
        ctx.drawImage(spr.gWalk1, -8, -8);
        ctx.restore();
      } else {
        const sprite = Math.floor(e.anim / 8) % 2 === 0 ? spr.gWalk1 : spr.gWalk2;
        ctx.drawImage(sprite, sx, sy);
      }
    } else if (e.type === 'koopa') {
      if (e.shell) {
        const sp = e.vx >= 0 ? spr.kShell : spr.kShellL;
        ctx.drawImage(sp, sx, sy);
      } else if (!e.alive) {
        ctx.save();
        ctx.translate(sx + 8, sy + 12);
        ctx.scale(1, -1);
        ctx.drawImage(spr.kWalk1, -8, -12);
        ctx.restore();
      } else {
        const sp = Math.floor(e.anim / 8) % 2 === 0
          ? (e.vx < 0 ? spr.kWalk1L : spr.kWalk1)
          : (e.vx < 0 ? spr.kWalk2L : spr.kWalk2);
        ctx.drawImage(sp, sx, sy);
      }
    }
  }
}

// --- Items (coins, score popups) ---
function renderItems (ox) {
  for (const it of items) {
    const sx = Math.round(it.x - ox);
    const sy = Math.round(it.y);
    if (it.type === 'coin') {
      const f = Math.floor(it.frame / 3) % 3;
      const coinSpr = [spr.coin1, spr.coin2, spr.coin3][f];
      ctx.drawImage(coinSpr, sx + 4, sy);
    } else if (it.type === 'score') {
      ctx.fillStyle = '#fff';
      ctx.font = '6px monospace';
      ctx.fillText(it.text, sx, sy);
    }
  }
}

// --- Mushrooms ---
function renderMushrooms (ox) {
  for (const m of mushrooms) {
    if (!m.active) continue;
    const sx = Math.round(m.x - ox);
    const sy = Math.round(m.y);
    if (sx > -T && sx < W + T) ctx.drawImage(spr.mushroom, sx, sy);
  }
}

// --- Particles ---
function renderParticles (ox) {
  ctx.fillStyle = '#c84c0c';
  for (const p of particles) {
    ctx.fillRect(Math.round(p.x - ox), Math.round(p.y), 4, 4);
  }
}

// --- Flag ---
function renderFlag (ox) {
  if (!flagObj) return;
  const fCol = 198;
  const sx = fCol * T - ox - 14;
  ctx.drawImage(spr.flag, sx, Math.round(flagObj.y));
}

// --- UI ---
function renderUI () {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0, 0, W, 28);

  ctx.fillStyle = '#fff';
  ctx.font = '7px monospace';

  // MARIO
  ctx.fillText('MARIO', 16, 10);
  ctx.fillText(String(score).padStart(6, '0'), 16, 20);

  // COINS
  ctx.fillStyle = '#f8b800';
  ctx.fillText('\u00D7' + String(coins).padStart(2, '0'), 88, 20);

  // WORLD
  ctx.fillStyle = '#fff';
  ctx.fillText('WORLD', 136, 10);
  ctx.fillText(' 1-1', 136, 20);

  // TIME
  ctx.fillText('TIME', 200, 10);
  ctx.fillText(' ' + String(time).padStart(3, '0'), 200, 20);
}

function renderCentered (text, y) {
  ctx.fillStyle = '#fff';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, y);
  ctx.textAlign = 'left';
}

// ==================== GAME STATE MACHINE ====================
function updateState () {
  stateTimer++;
  frame++;

  switch (state) {
    case 'title':
      if (kStart()) {
        ensureAudio();
        state = 'worldStart';
        stateTimer = 0;
        score = 0; coins = 0; lives = 3; time = 400;
        buildLevel();
      }
      break;

    case 'worldStart':
      if (stateTimer > 150) {  // ~2.5 seconds
        state = 'playing';
        stateTimer = 0;
      }
      break;

    case 'playing':
      if (player.powering) {
        player.powerTimer--;
        if (player.powerTimer <= 0) {
          if (player.powering === 'grow') {
            player.big = true; player.h = 28; player.y -= 12;
          }
          player.powering = null;
        }
        updateCamera(); updateItems(); updateParticles();
        updateBouncingBlocks(); updateMushrooms();
      } else {
        updatePlayer();
        updateEnemies();
        checkPlayerEnemyCollisions();
        checkMushroomCollision();
        updateMushrooms();
        updateItems();
        updateParticles();
        updateBouncingBlocks();
        updateCamera();
        if (player.invuln > 0) player.invuln--;
      }
      break;

    case 'dying':
      // Death animation: Mario pops up then falls
      player.vy += GRAVITY_B;
      player.y += player.vy;
      if (stateTimer > 120) {
        lives--;
        if (lives <= 0) {
          state = 'gameOver';
          stateTimer = 0;
          sfx('gameover');
        } else {
          state = 'worldStart';
          stateTimer = 0;
          time = 400;
          buildLevel();
        }
      }
      break;

    case 'gameOver':
      if (stateTimer > 180) {
        state = 'title';
        stateTimer = 0;
      }
      break;

    case 'levelComplete': {
      // Flag slides down
      if (flagObj && !flagObj.landed) {
        flagObj.y += 2;
        if (flagObj.y >= 12 * T) {
          flagObj.y = 12 * T;
          flagObj.landed = true;
          player.finishWalk = true;
        }
      }
      // Mario walks to castle
      if (player.finishWalk) {
        player.x += 1;
        player.dir = 1;
        player.anim++;
        // Apply gravity
        player.vy += GRAVITY_B;
        if (player.vy > MAX_FALL) player.vy = MAX_FALL;
        player.y += player.vy;
        resolveVertical(player);
        updateCamera();

        if (player.x > 204 * T) {
          // Reached castle – tally time
          if (time > 0 && stateTimer % 2 === 0) {
            time--;
            score += 50;
          }
        }
      }
      // Update items/particles for visual effects
      updateItems();
      updateParticles();
      updateBouncingBlocks();
      break;
    }
  }
}

// ==================== MAIN LOOP ====================
function gameLoop () {
  updateState();
  render();
  requestAnimationFrame(gameLoop);
}

// ==================== INIT ====================
function init () {
  initSprites();
  buildLevel();
  state = 'title';
  requestAnimationFrame(gameLoop);
}

window.addEventListener('load', init);

})();
