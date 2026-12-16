// NAIXBOX block registry. Numeric IDs are stable world/save identifiers.
export const BLOCK = Object.freeze({ AIR: 0, STONE: 1, GRASS: 2, DIRT: 3, WOOD: 4, LEAVES: 5, BEDROCK: 6, COBBLESTONE: 7, PLANKS: 8, CRAFTING_TABLE: 9, OAK_SAPLING: 10, GIANT_OAK_SAPLING: 11, CHEST: 12, OAK_DOOR: 13, OAK_LADDER: 14, OAK_TRAPDOOR: 15, SAND: 16, SANDSTONE: 17, GRAVEL: 18, CLAY: 19, WATER: 20 });

// 8x8 nearest-neighbour pixel patterns. Digits index each block's palette.
const pixels = rows => rows.join("").split("").map(Number);
const stone = pixels(["00010000","00111000","00010010","10000000","00001000","00100100","00000010","01000000"]);
const dirt = pixels(["00100010","00010000","10000100","00001001","01000000","00010010","00100000","10001000"]);
const grassTop = pixels(["01000100","00100010","10001001","00100100","01010010","10000100","00101001","01000100"]);
const grassSide = pixels([
  "00000000",
  "01000100",
  "22212222",
  "23222232",
  "22242222",
  "32222223",
  "22232222",
  "23222222"
]);
const woodSide = pixels(["00100010","00100010","00110010","00100010","00010010","00100010","00100011","00100010"]);
const woodEnd = pixels(["00010000","00111000","01122100","01222110","01222110","00122100","00011000","00010000"]);
const leaves = pixels(["01020100","10201020","02010201","20102010","01020102","10201020","02010201","20102010"]);
const bedrock = pixels(["01010100","10101010","00110101","11001010","01010110","10110001","00101101","11010100"]);
const cobble = pixels(["01100110","11011001","00110110","10101100","01110011","11001101","00110110","10110010"]);
const planks = pixels(["00000000","11111111","22222222","11111111","00000000","22222222","11111111","22222222"]);
const tableSide = pixels(["11111111","22222222","33333333","11111111","22222222","33333333","11111111","22222222"]);
const tableTop = pixels(["01221012","12222121","22212222","21222122","01221012","12222121","22212222","21222122"]);
const chestSide = pixels(["11111111","12222221","12333321","12333321","12333321","12222221","11111111","00000000"]);
const chestTop = pixels(["11111111","12222221","12333321","12333321","12222221","11111111","00000000","00000000"]);
// Detailed oak utility-block textures: dark seams, warm grain, inset panels and hardware.
const oakDoor = pixels([
  "01111110",
  "01222210",
  "01233210",
  "01222210",
  "01222210",
  "01233210",
  "01222210",
  "01111110"
]);
const oakLadder = pixels([
  "10000001",
  "12222221",
  "10000001",
  "13333331",
  "10000001",
  "13333331",
  "10000001",
  "12222221"
]);
const sand = pixels(["00010000","00111000","01000100","00001000","00100010","00010000","01000010","00001000"]);
const sandstone = pixels(["00000000","00100100","00000000","11111111","00000000","00100100","00000000","11111111"]);
const gravel = pixels(["01000100","10001001","00100010","01010000","10000100","00101001","01000010","10010000"]);
const clay = pixels(["00010000","00100010","00001000","01000100","00010010","00100000","10001000","00000100"]);
const water = pixels(["00000000","00100100","00000000","01000010","00000000","00100100","00000000","01000010"]);
const oakTrapdoor = pixels([
  "11111111",
  "12222221",
  "12222221",
  "13333331",
  "12222221",
  "12222221",
  "13333331",
  "11111111"
]);

// Shape coordinates use a 16x16x16 grid inside each world cell.
const FULL_CUBE = Object.freeze([[0,0,0,16,16,16]]);
const SHAPE_REGISTRY = Object.freeze({
  [BLOCK.OAK_DOOR]: (state={}) => {
    const face=state.face||"pz", open=!!state.open, left=state.hinge!=="right";
    // Closed panel spans the doorway; opening rotates its thin edge onto a side.
    if(face==="px"||face==="nx") {
      if(!open) return [[6,0,0,10,16,16]];
      return [[0,0,left?0:14,16,16,left?2:16]];
    }
    if(!open) return [[0,0,6,16,16,10]];
    return [[left?0:14,0,0,left?2:16,16,16]];
  },
  [BLOCK.OAK_LADDER]: (state={}) => {
    // One shallow shape keeps the ladder cheap to render; its pixel texture
    // supplies the rails and rungs without creating many separate meshes.
    const face=state.face||"pz";
    if(face==="pz") return [[0,0,0,16,16,1]];
    if(face==="nz") return [[0,0,15,16,16,16]];
    if(face==="px") return [[0,0,0,1,16,16]];
    return [[15,0,0,16,16,16]];
  },
  [BLOCK.OAK_TRAPDOOR]: (state={}) => {
    if(state.open) {
      if(state.face==="px"||state.face==="nx") return [[0,state.hinge==="top"?14:0,0,16,state.hinge==="top"?16:2,16]];
      if(state.face==="pz"||state.face==="nz") return [[0,state.hinge==="top"?14:0,0,16,state.hinge==="top"?16:2,16]];
      return [[0,0,14,16,16,16]];
    }
    if(state.face==="px"||state.face==="nx") return [[state.face==="px"?13:2,0,0,state.face==="px"?15:3,16,16]];
    if(state.face==="pz"||state.face==="nz") return [[0,0,state.face==="pz"?13:2,16,16,state.face==="pz"?15:3]];
    return [[0,state.top?13:0,0,16,state.top?15:3,16]];
  }
});
export function getBlockShapeBoxes(id,state={},purpose="render") {
  const shape=SHAPE_REGISTRY[Number(id)];
  if(shape) return purpose==="collision" && Number(id)===BLOCK.OAK_LADDER ? [] : shape(state||{});
  return getBlockDef(id).solid ? FULL_CUBE : [];
}
export function blockOccludesFace(id,state={}) {
  const boxes=getBlockShapeBoxes(id,state,"occlusion");
  return boxes.length===1 && boxes[0][0]===0 && boxes[0][1]===0 && boxes[0][2]===0 &&
    boxes[0][3]===16 && boxes[0][4]===16 && boxes[0][5]===16;
}

export const BLOCK_DEFINITIONS = Object.freeze([
  { id: BLOCK.AIR, key: "air", displayName: "Air", solid: false, transparent: true, breakable: false, survivalBreakable: false, color: 0x000000, palette: [0x000000] },
  { id: BLOCK.STONE, key: "stone", displayName: "Stone", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 7.5, color: 0x858991, palette: [0x858991,0x737982,0x9ba0a8], pixels: stone },
  { id: BLOCK.GRASS, key: "grass", displayName: "Grass Block", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.55, color: 0x668f3d, palette: [0x75b943,0x4f8a2e,0x8b633d,0x704b2f,0xa1764b],
    sidePalette: [0x78bd43,0x4d8b2d,0x8c633d,0x704b2f,0xa77a4d],
    topPalette: [0x6fae3b,0x4f8a2e,0x8b633d,0x704b2f,0xa1764b],
    bottomPalette: [0x7a5738,0x68472f,0x8a6544],
    pixels: grassSide, topPixels: grassTop, bottomPixels: dirt },
  { id: BLOCK.DIRT, key: "dirt", displayName: "Dirt", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.4, color: 0x7a5738, palette: [0x7a5738,0x68472f,0x8a6544], pixels: dirt },
  { id: BLOCK.WOOD, key: "wood", displayName: "Oak Log", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 1.8, color: 0x805a30, palette: [0x805a30,0x6d4926,0x9a7040], pixels: woodSide, topPixels: woodEnd, bottomPixels: woodEnd },
  { id: BLOCK.LEAVES, key: "leaves", displayName: "Oak Leaves", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.25, color: 0x3f6b2c, palette: [0x3f6b2c,0x315923,0x54863a], pixels: leaves },
  { id: BLOCK.BEDROCK, key: "bedrock", displayName: "Bedrock", solid: true, transparent: false, breakable: false, survivalBreakable: false, color: 0x383838, palette: [0x383838,0x292929,0x4a4a4a], pixels: bedrock },
  { id: BLOCK.COBBLESTONE, key: "cobblestone", displayName: "Cobblestone", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 2.8, color: 0x777b80, palette: [0x777b80,0x62666c,0x92969c], pixels: cobble },
  { id: BLOCK.PLANKS, key: "planks", displayName: "Oak Planks", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 1.5, color: 0x9a713f, palette: [0x9a713f,0x805a30,0xb28750], pixels: planks },
  { id: BLOCK.CRAFTING_TABLE, key: "crafting_table", displayName: "Crafting Table", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 1.5, color: 0x8b6035, palette: [0x8b6035,0x6f4928,0xb08049,0x5a3b25], pixels: tableSide, topPixels: tableTop, topPalette: [0x8b6035,0x6f4928,0xb08049,0x5a3b25] },
  { id: BLOCK.OAK_SAPLING, key: "oak_sapling", displayName: "Oak Sapling", solid: false, transparent: true, breakable: true, survivalBreakable: true, breakTime: 0.15, color: 0x4c913c, palette: [0x315923,0x3f6b2c,0x75b943], pixels: leaves },
  { id: BLOCK.GIANT_OAK_SAPLING, key: "giant_oak_sapling", displayName: "Giant Oak Sapling", solid: false, transparent: true, breakable: true, survivalBreakable: true, breakTime: 0.15, color: 0x2f7135, palette: [0x24552b,0x347b35,0x75b943], pixels: leaves },
  { id: BLOCK.CHEST, key: "chest", displayName: "Chest", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 1.2, color: 0x9a642e, palette: [0x70451f,0x98602c,0xbd8748,0xe0b477], pixels: chestSide, topPixels: chestTop, topPalette: [0x70451f,0x98602c,0xbd8748,0xe0b477] },
  { id: BLOCK.OAK_DOOR, key: "oak_door", displayName: "Oak Door", solid: true, transparent: true, breakable: true, survivalBreakable: true, breakTime: 1.0, color: 0x9a713f, palette: [0x4b2d19,0x70451f,0xb47a43,0xe0b477], pixels: oakDoor },
  { id: BLOCK.OAK_LADDER, key: "oak_ladder", displayName: "Oak Ladder", solid: false, transparent: true, breakable: true, survivalBreakable: true, breakTime: 0.35, color: 0x9a713f, palette: [0x4b2d19,0x70451f,0xbd8748,0xe0b477], pixels: oakLadder },
  { id: BLOCK.OAK_TRAPDOOR, key: "oak_trapdoor", displayName: "Oak Trapdoor", solid: true, transparent: true, breakable: true, survivalBreakable: true, breakTime: 0.8, color: 0x9a713f, palette: [0x4b2d19,0x70451f,0xb47a43,0xe0b477], pixels: oakTrapdoor },
  { id: BLOCK.SAND, key: "sand", displayName: "Sand", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.35, color: 0xd8c58a, palette: [0xd8c58a,0xc8b477,0xe7d69b], pixels: sand },
  { id: BLOCK.SANDSTONE, key: "sandstone", displayName: "Sandstone", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 1.2, color: 0xc5ad78, palette: [0xc5ad78,0xb69b67,0xd8c18b], pixels: sandstone },
  { id: BLOCK.GRAVEL, key: "gravel", displayName: "Gravel", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.45, color: 0x88877f, palette: [0x88877f,0x74736d,0xa09f96], pixels: gravel },
  { id: BLOCK.CLAY, key: "clay", displayName: "Clay", solid: true, transparent: false, breakable: true, survivalBreakable: true, breakTime: 0.6, color: 0x9a9b91, palette: [0x9a9b91,0x85877f,0xb0b0a4], pixels: clay },
  { id: BLOCK.WATER, key: "water", displayName: "Water", solid: false, transparent: true, breakable: false, survivalBreakable: false, color: 0x4c9dc4, palette: [0x4c9dc4,0x3d83ae,0x72b8d5], pixels: water }
]);

const registry = new Map(BLOCK_DEFINITIONS.map(definition => [definition.id, Object.freeze({ ...definition })]));
export function getBlockDef(id) { return registry.get(Number(id)) || registry.get(BLOCK.AIR); }
export function getBlockId(key) { const definition = BLOCK_DEFINITIONS.find(item => item.key === key); return definition ? definition.id : BLOCK.AIR; }
