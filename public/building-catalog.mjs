import { presetSize, rotatePresetPoint } from './preset-geometry.mjs';
import { propTiles } from './prop-catalog.mjs';

export const BUILDING_CATEGORIES = Object.freeze(['Taverns', 'Inns', 'Shops', 'Houses', 'Stables']);

// A dot leaves the existing map untouched. Capitals mark exposed stone and thresholds.
const terrain = {
  '#': { tile: 'wall' },
  w: { tile: 'wood', roof: 'cover' },
  s: { tile: 'stone', roof: 'cover' },
  d: { tile: 'sand', roof: 'cover' },
  D: { tile: 'wood', roof: 'open' },
  S: { tile: 'stone', roof: 'open' },
  r: { tile: 'road', roof: 'open' },
  g: { tile: 'grass', roof: 'open' },
};

const templates = [
  {
    id: 'hearthside-tavern', name: 'Hearthside Tavern', category: 'Taverns',
    description: 'A busy common room with a service bar, group seating, and a separate stone kitchen.',
    floors: [{
      label: 'Tavern and kitchen', entrance: [5, 8], rows: [
        '###########',
        '#wwwwww#ss#',
        '#wwwwww#ss#',
        '#wwwwwwDss#',
        '#wwwwww####',
        '#wwwwwwwww#',
        '#wwwwwwwww#',
        '#wwwwwwwww#',
        '#####D#####',
      ],
      objects: [
        ['wood-door', 5, 8, { name: 'Tavern entrance', open: true }],
        ['wood-door', 7, 3, { name: 'Kitchen door', open: true, rotation: 1 }],
        ['barrel', 1, 1], ['barrel', 2, 1], ['bar-counter', 1, 2],
        ['mug', 1, 2], ['feast', 2, 2], ['stool', 1, 3], ['stool', 2, 3],
        ['round-table', 4, 2], ['candle', 4, 2], ['chair', 4, 1, { rotation: 2 }],
        ['chair', 5, 2, { rotation: 3 }], ['torch', 6, 1],
        ['crate', 8, 1, { name: 'Larder crate', items: ['rations'] }],
        ['brazier', 9, 1, { name: 'Kitchen hearth' }], ['workbench', 9, 2, { name: 'Prep table' }], ['feast', 9, 2],
        ['banquet-table', 1, 5], ['feast', 1, 5], ['lamp', 2, 5], ['bench', 1, 6],
        ['rug', 4, 6], ['round-table', 6, 5], ['mug', 6, 5], ['chair', 6, 6], ['chair', 6, 4, { rotation: 2 }],
        ['brazier', 9, 5, { name: 'Common room hearth' }], ['bench', 8, 6],
        ['noticeboard', 9, 7, { text: 'Hot stew until the fire goes out. Leave messages for other travelers here.' }],
      ],
    }],
  },
  {
    id: 'lantern-taproom', name: 'Lantern Taproom', category: 'Taverns',
    description: 'A small alehouse with a side door and an outdoor patio for extra tables.',
    floors: [{
      label: 'Taproom and patio', entrance: [4, 4], rows: [
        '.#######.',
        '.#wwwww#.',
        '.#wwwww#.',
        '.#wwwwwD.',
        '.###D###.',
        '.SrrrrrS.',
        '.SrrrrrS.',
        '..rrrrr..',
      ],
      objects: [
        ['wood-door', 4, 4, { name: 'Patio door', open: true }],
        ['wood-door', 7, 3, { name: 'Side door', open: true, rotation: 1 }],
        ['bar-counter', 2, 1], ['mug', 2, 1], ['strongbox', 3, 1, { name: 'Till', coins: 7 }],
        ['barrel', 2, 2, { name: 'House ale keg' }], ['stool', 3, 2], ['torch', 2, 3],
        ['round-table', 5, 1], ['candle', 5, 1], ['chair', 6, 1, { rotation: 3 }], ['chair', 5, 2],
        ['noticeboard', 6, 2, { text: 'Local ale on tap. Runners and river crews welcome.' }],
        ['fence', 1, 5, { rotation: 1 }], ['banquet-table', 2, 5], ['mug', 2, 5], ['bench', 2, 7],
        ['table', 6, 5], ['feast', 6, 5], ['stool', 6, 7], ['lantern', 7, 6],
        ['signpost', 7, 5, { name: 'Lantern Taproom sign', text: 'A painted lantern swings gently above the patio.' }],
      ],
    }],
  },
  {
    id: 'wayfarer-inn', name: 'Wayfarer Inn', category: 'Inns',
    description: 'A reception desk, kitchen, and dining hall with four guest rooms upstairs.',
    floors: [{
      label: 'Reception and dining hall', entrance: [6, 9], rows: [
        '#############',
        '#wwwwwww#sss#',
        '#wwwwwwwDsss#',
        '#wwwwwww#sss#',
        '#wwwwwww#####',
        '#wwwwwwwwwww#',
        '#wwwwwwwwwww#',
        '#wwwwwwwwwww#',
        '#wwwwwwwwwww#',
        '######D######',
      ],
      objects: [
        ['wood-door', 6, 9, { name: 'Inn entrance', open: true }],
        ['wood-door', 8, 2, { name: 'Kitchen door', open: true, rotation: 1 }],
        ['stairs', 10, 7, { name: 'Stairs to guest rooms', passageLevel: 1 }],
        ['barrel', 1, 1], ['crate', 2, 1, { name: 'Pantry supplies', items: ['rations'] }],
        ['bar-counter', 1, 2], ['mug', 1, 2], ['lamp', 2, 2], ['stool', 1, 3], ['stool', 2, 3],
        ['round-table', 5, 2], ['feast', 5, 2], ['chair', 5, 1, { rotation: 2 }], ['chair', 6, 2, { rotation: 3 }],
        ['brazier', 11, 1, { name: 'Kitchen hearth' }], ['barrel', 9, 1], ['workbench', 11, 2, { name: 'Cook’s table' }],
        ['feast', 11, 2], ['sack', 11, 3],
        ['banquet-table', 2, 5], ['feast', 2, 5], ['candle', 3, 5], ['bench', 2, 6],
        ['round-table', 7, 5], ['mug', 7, 5], ['chair', 7, 6], ['chair', 8, 5, { rotation: 3 }],
        ['desk', 2, 8, { name: 'Reception desk', text: 'The guest book lies open beside the room keys.' }],
        ['books', 2, 8, { name: 'Guest book' }], ['torch', 11, 7], ['rug', 5, 8],
        ['noticeboard', 8, 8, { text: 'Rooms upstairs. Breakfast is served in the common room at sunrise.' }],
      ],
    }, {
      label: 'Guest rooms', rows: [
        '#############',
        '#wwww#wwwwww#',
        '#wwww#wwwwww#',
        '#wwww#wwwwww#',
        '##D#####D####',
        '#wwwwwwwwwww#',
        '##D####D##ww#',
        '#wwww#www#ww#',
        '#wwww#www#ww#',
        '#############',
      ],
      objects: [
        ['stairs', 10, 7, { name: 'Stairs to the dining hall', rotation: 2, passageLevel: 0 }],
        ['wood-door', 2, 4, { name: 'West guest room', open: true }], ['wood-door', 8, 4, { name: 'Family room', open: true }],
        ['wood-door', 2, 6, { name: 'South guest room', open: true }], ['wood-door', 7, 6, { name: 'Single room', open: true }],
        ['bed', 1, 1], ['wardrobe', 1, 3], ['desk', 4, 1], ['lamp', 4, 1], ['chair', 4, 2], ['rug', 2, 2],
        ['bed', 6, 1], ['bed', 11, 1], ['wardrobe', 11, 3], ['table', 8, 1], ['candle', 8, 1], ['chest', 6, 3],
        ['bed', 1, 7], ['chest', 4, 8], ['lamp', 4, 7],
        ['bed', 6, 7], ['wardrobe', 8, 8], ['lantern', 8, 7],
        ['torch', 1, 5], ['torch', 11, 5], ['rug', 4, 5], ['banner', 11, 8],
      ],
    }],
  },
  {
    id: 'drovers-inn', name: 'Drovers’ Inn', category: 'Inns',
    description: 'A single-storey roadside inn with a bunkroom, a private room, and supper tables.',
    floors: [{
      label: 'Common room and lodging', entrance: [5, 8], rows: [
        '############',
        '#wwww#wwwww#',
        '#wwww#wwwww#',
        '#wwww#wwwww#',
        '##D#####D###',
        '#wwwwwwwwww#',
        '#wwwwwwwwww#',
        '#wwwwwwwwww#',
        '#####D######',
      ],
      objects: [
        ['wood-door', 5, 8, { name: 'Inn entrance', open: true }],
        ['wood-door', 2, 4, { name: 'Bunkroom door', open: true }], ['wood-door', 8, 4, { name: 'Private room door', open: true }],
        ['bed', 1, 1], ['bed', 4, 1], ['bedroll', 2, 1], ['bedroll', 3, 1], ['lantern', 3, 3], ['chest', 1, 3],
        ['bed', 10, 1], ['wardrobe', 6, 1], ['desk', 7, 1], ['lamp', 7, 1], ['chair', 7, 2], ['rug', 8, 3],
        ['barrel', 1, 5], ['bar-counter', 3, 5], ['mug', 3, 5], ['feast', 4, 5], ['stool', 3, 6], ['stool', 4, 6],
        ['brazier', 10, 5, { name: 'Common room hearth' }], ['banquet-table', 7, 6], ['feast', 7, 6], ['candle', 8, 6],
        ['bench', 7, 7], ['table', 1, 7], ['mug', 1, 7], ['rug', 5, 7],
        ['noticeboard', 10, 7, { text: 'Request a bunk at the counter. Wake-up calls available for early departures.' }],
      ],
    }],
  },
  {
    id: 'trail-supply', name: 'Trail Supply Shop', category: 'Shops',
    description: 'An adventuring outfitter with a sales floor and a storeroom stocked with basic gear.',
    floors: [{
      label: 'Shop and stockroom', entrance: [4, 6], rows: [
        '########',
        '#ssssss#',
        '#ssssss#',
        '##D#####',
        '#wwwwww#',
        '#wwwwww#',
        '####D###',
      ],
      objects: [
        ['wood-door', 4, 6, { name: 'Shop entrance', open: true }], ['wood-door', 2, 3, { name: 'Stockroom door' }],
        ['crate', 1, 1, { name: 'Camping supplies', items: ['rope', 'tinderbox', 'bedroll'] }],
        ['barrel', 2, 1, { name: 'Trail rations', items: ['rations', 'rations', 'rations'] }],
        ['chest', 3, 1, { name: 'Reserve stock', items: ['lantern-hooded', 'oil', 'rope'] }],
        ['bookshelf', 6, 1, { name: 'Stock ledgers', text: 'The ledger lists recent orders for rope, torches, and winter coats.' }],
        ['crate', 6, 2, { name: 'Wrapped torches', items: ['torch', 'torch'] }], ['torch', 4, 2],
        ['table', 1, 4, { name: 'Gear display' }], ['sack', 1, 4, { name: 'Sample supplies', items: ['rations'] }],
        ['bar-counter', 4, 4, { name: 'Sales counter' }], ['lamp', 4, 4], ['strongbox', 5, 4, { name: 'Shop till', coins: 14 }],
        ['rug', 3, 5], ['noticeboard', 6, 5, { text: 'Ask about rope, lighting, and rations before taking the north road.' }],
      ],
    }],
  },
  {
    id: 'ember-smithy', name: 'Ember Smithy', category: 'Shops',
    description: 'A stone forge and stockroom with a loading apron and a display for finished work.',
    floors: [{
      label: 'Forge and shop', entrance: [3, 5], rows: [
        '##########',
        '#ssss#sss#',
        '#ssssDsss#',
        '#ssss#sss#',
        '#sssss####',
        '###D######',
        '.SSSSSSSS.',
        '..rrrrrr..',
      ],
      objects: [
        ['wood-door', 3, 5, { name: 'Forge entrance', open: true }],
        ['wood-door', 5, 2, { name: 'Stockroom door', rotation: 1 }],
        ['brazier', 1, 1, { name: 'Forge fire' }], ['anvil', 2, 1], ['workbench', 4, 1, { name: 'Smith’s bench' }], ['lamp', 4, 1],
        ['barrel', 1, 2, { name: 'Quenching barrel' }], ['crate', 4, 3, { name: 'Iron billets' }], ['sack', 1, 4, { name: 'Coal sack' }],
        ['desk', 8, 1, { name: 'Order desk', text: 'The smith’s order book lists farm tools and a delivery of iron hinges.' }],
        ['scroll', 8, 1, { name: 'Commission slip' }], ['weapon-rack', 6, 3, { items: ['dagger', 'handaxe', 'light-hammer'] }],
        ['chest', 8, 3, { name: 'Finished hardware', items: ['smiths-tools'] }], ['lantern', 6, 1],
        ['signpost', 2, 6, { name: 'Smithy sign', text: 'Orders and repairs taken at the door.' }],
        ['market-stall', 5, 6, { name: 'Finished goods display' }], ['lamp', 5, 6], ['cart', 2, 7],
      ],
    }],
  },
  {
    id: 'greenbriar-apothecary', name: 'Greenbriar Apothecary', category: 'Shops',
    description: 'A remedy shop with a workbench, potion cabinet, and a small herb garden.',
    floors: [{
      label: 'Shop and herb garden', entrance: [3, 6], rows: [
        '#######.',
        '#wwwww#g',
        '#wwwww#g',
        '#wwwwwDg',
        '#wwwww#g',
        '#wwwww#g',
        '###D###g',
        '..rrr.gg',
      ],
      objects: [
        ['wood-door', 3, 6, { name: 'Shop entrance', open: true }],
        ['wood-door', 6, 3, { name: 'Garden door', open: true, rotation: 1 }],
        ['bookshelf', 1, 1, { name: 'Reference shelf', text: 'The shelf holds field guides and a hand-copied calendar of local plants.' }],
        ['ornate-chest', 3, 1, { name: 'Potion cabinet', items: ['potion-of-healing', 'healers-kit'], locked: true, dc: 12 }],
        ['workbench', 5, 1, { name: 'Apothecary’s bench' }], ['pottery', 5, 1, { name: 'Glazed mixing bowl' }],
        ['bar-counter', 1, 3, { name: 'Sales counter' }], ['lamp', 1, 3], ['books', 2, 3, { name: 'Order book' }],
        ['table', 1, 5, { name: 'Remedy display' }], ['urn', 1, 5, { items: ['herbalism-kit'] }], ['rug', 3, 4],
        ['noticeboard', 5, 5, { text: 'Salves, remedies, and advice for travelers. Leave special orders at the counter.' }],
        ['flowers', 7, 1], ['flowers', 7, 2], ['bush', 7, 4], ['sack', 7, 5, { name: 'Gardening sack' }], ['pottery', 6, 7],
      ],
    }],
  },
  {
    id: 'farm-cottage', name: 'Farm Cottage', category: 'Houses',
    description: 'A compact one-room home with a hearth, bed, dining table, and storage.',
    floors: [{
      label: 'Cottage', entrance: [3, 5], rows: [
        '######',
        '#wwsw#',
        '#wwww#',
        '#wwww#',
        '#wwww#',
        '###D##',
      ],
      objects: [
        ['wood-door', 3, 5, { name: 'Cottage door', open: true }],
        ['bed', 1, 1], ['brazier', 3, 1, { name: 'Cooking hearth' }], ['desk', 4, 1, { name: 'Sideboard' }], ['lantern', 4, 1],
        ['chest', 1, 3, { name: 'Household chest' }], ['table', 3, 3], ['feast', 3, 3], ['chair', 4, 3, { rotation: 3 }],
        ['rug', 2, 4], ['sack', 1, 4, { name: 'Flour sack' }],
      ],
    }],
  },
  {
    id: 'merchant-townhouse', name: 'Merchant Townhouse', category: 'Houses',
    description: 'A furnished family home with a dining room, upper bedrooms, and an attic study.',
    floors: [{
      label: 'Sitting room and pantry', entrance: [4, 8], rows: [
        '#########',
        '#www#www#',
        '#wwwDwww#',
        '######ww#',
        '#wwwwwww#',
        '#wwwwwww#',
        '#wwwwwww#',
        '#wwwwwww#',
        '####D####',
      ],
      objects: [
        ['wood-door', 4, 8, { name: 'Townhouse entrance', open: true }], ['wood-door', 4, 2, { name: 'Pantry door', open: true, rotation: 1 }],
        ['stairs', 7, 2, { name: 'Stairs to the bedrooms', passageLevel: 1 }],
        ['brazier', 1, 1, { name: 'Pantry hearth' }], ['workbench', 2, 1, { name: 'Work table' }], ['feast', 2, 1], ['barrel', 1, 2],
        ['wardrobe', 5, 1, { name: 'Cloak cupboard' }], ['torch', 7, 3], ['bookshelf', 1, 4], ['desk', 2, 4], ['lamp', 2, 4],
        ['banquet-table', 1, 6], ['feast', 1, 6], ['candle', 2, 6], ['bench', 1, 7], ['chair', 3, 6, { rotation: 3 }],
        ['round-table', 6, 5], ['pottery', 6, 5], ['chair', 5, 5, { rotation: 1 }], ['chair', 6, 6],
        ['brazier', 7, 7, { name: 'Sitting room hearth' }], ['rug', 3, 7],
      ],
    }, {
      label: 'Bedrooms', rows: [
        '#########',
        '#www#www#',
        '#www#www#',
        '##D##www#',
        '#wwwwwww#',
        '##D##www#',
        '#www#www#',
        '#www#www#',
        '#########',
      ],
      objects: [
        ['stairs', 7, 2, { name: 'Stairs to the sitting room', rotation: 2, passageLevel: 0 }],
        ['stairs', 7, 5, { name: 'Stairs to the attic', passageLevel: 2 }],
        ['wood-door', 2, 3, { name: 'Bedroom door', open: true }], ['wood-door', 2, 5, { name: 'Guest room door', open: true }],
        ['bed', 1, 1], ['desk', 3, 1], ['candle', 3, 1], ['chest', 3, 2],
        ['bed', 1, 6], ['wardrobe', 3, 7], ['lantern', 3, 6], ['rug', 2, 4],
        ['banner', 5, 1], ['wardrobe', 6, 1], ['torch', 7, 4], ['table', 5, 7], ['books', 5, 7], ['chair', 6, 7, { rotation: 3 }],
      ],
    }, {
      label: 'Attic study', rows: [
        '.........',
        '.........',
        '.........',
        '...######',
        '...#wwww#',
        '...#wwww#',
        '...#wwww#',
        '...######',
        '.........',
      ],
      objects: [
        ['stairs', 7, 5, { name: 'Stairs to the bedrooms', rotation: 2, passageLevel: 1 }],
        ['bookshelf', 4, 4, { name: 'Family records', text: 'Books of accounts and old family letters line the shelf.' }],
        ['desk', 5, 4, { name: 'Writing desk' }], ['scroll', 5, 4, { name: 'Unfinished letter' }], ['chair', 5, 6],
        ['chest', 4, 6, { name: 'Document chest', items: ['book'] }], ['lamp', 6, 4], ['rug', 6, 6],
      ],
    }],
  },
  {
    id: 'village-stable', name: 'Village Stable', category: 'Stables',
    description: 'Two sheltered stalls with a central aisle, watering barrels, and a tack bench.',
    floors: [{
      label: 'Stalls and tack bench', entrance: [4, 6], rows: [
        '##########',
        '#dd#ss#dd#',
        '#dd#ss#dd#',
        '#ddDssDdd#',
        '#ss#ss#ss#',
        '#ssssssss#',
        '####DD####',
        '..rrrrrr..',
      ],
      objects: [
        ['wood-door', 4, 6, { name: 'Stable doors (left)', open: true }], ['wood-door', 5, 6, { name: 'Stable doors (right)', open: true }],
        ['wood-door', 3, 3, { name: 'West stall gate', open: true, rotation: 1 }],
        ['wood-door', 6, 3, { name: 'East stall gate', open: true, rotation: 1 }],
        ['fence', 1, 4], ['fence', 2, 4], ['fence', 7, 4], ['fence', 8, 4],
        ['barrel', 1, 1, { name: 'West stall watering barrel' }], ['barrel', 8, 1, { name: 'East stall watering barrel' }],
        ['sack', 2, 1, { name: 'Oat sack' }], ['sack', 7, 1, { name: 'Oat sack' }], ['lantern', 4, 2], ['lantern', 5, 4],
        ['workbench', 1, 5, { name: 'Tack bench' }], ['crate', 8, 5, { name: 'Stable supplies', items: ['rope'] }],
        ['signpost', 2, 7, { text: 'Stabling and water available. Ask the stablehand about feed.' }],
      ],
    }],
  },
  {
    id: 'coach-house-stable', name: 'Coach House Stable', category: 'Stables',
    description: 'Four stalls, a tack room, and a loading apron with a storage loft overhead.',
    floors: [{
      label: 'Stalls and coach yard', entrance: [4, 8], rows: [
        '#############',
        '#dd#ss#dd#ss#',
        '#ddDssDdd#ss#',
        '#dd#ss#dd#ss#',
        '####ss####D##',
        '#dd#ssssssss#',
        '#ddDss#dd#ss#',
        '#dd#ssDdd#ss#',
        '####DD#####D#',
        '..rrrrrrrrrr.',
      ],
      objects: [
        ['wood-door', 4, 8, { name: 'Coach doors (left)', open: true }], ['wood-door', 5, 8, { name: 'Coach doors (right)', open: true }],
        ['wood-door', 11, 8, { name: 'Service entrance', open: true }], ['wood-door', 10, 4, { name: 'Tack room door', open: true }],
        ['wood-door', 3, 2, { name: 'Northwest stall gate', open: true, rotation: 1 }],
        ['wood-door', 6, 2, { name: 'Northeast stall gate', open: true, rotation: 1 }],
        ['wood-door', 3, 6, { name: 'Southwest stall gate', open: true, rotation: 1 }],
        ['wood-door', 6, 7, { name: 'Southeast stall gate', open: true, rotation: 1 }],
        ['stairs', 8, 5, { name: 'Stairs to the hayloft', passageLevel: 1 }],
        ['barrel', 1, 1, { name: 'Watering barrel' }], ['barrel', 8, 1, { name: 'Watering barrel' }],
        ['barrel', 1, 5, { name: 'Watering barrel' }], ['barrel', 8, 7, { name: 'Watering barrel' }],
        ['sack', 2, 1, { name: 'Oat sack' }], ['sack', 7, 1, { name: 'Oat sack' }], ['lantern', 5, 3], ['lantern', 4, 7],
        ['workbench', 10, 1, { name: 'Harness bench' }], ['crate', 11, 1, { name: 'Harness supplies', items: ['rope'] }],
        ['chest', 11, 3, { name: 'Tool chest', items: ['light-hammer', 'block-and-tackle'] }], ['lamp', 10, 1],
        ['cart', 7, 9], ['signpost', 2, 9, { name: 'Coach house sign', text: 'Coaches load here. Leave the center of the apron clear.' }],
      ],
    }, {
      label: 'Hayloft', rows: [
        '.............',
        '.............',
        '...#########.',
        '...#wwwwwww#.',
        '...#wwwwwww#.',
        '...#wwwwwww#.',
        '...#wwwwwww#.',
        '...#########.',
        '.............',
        '.............',
      ],
      objects: [
        ['stairs', 8, 5, { name: 'Stairs to the coach yard', rotation: 2, passageLevel: 0 }],
        ['crate', 4, 3, { name: 'Bale stack' }], ['crate', 5, 3, { name: 'Bale stack' }], ['sack', 6, 3, { name: 'Feed sack' }],
        ['barrel', 10, 3, { name: 'Winter feed' }], ['crate', 10, 4, { name: 'Spare tack', items: ['rope'] }],
        ['workbench', 4, 6, { name: 'Repair bench' }], ['lamp', 4, 6], ['bedroll', 10, 6], ['lantern', 7, 3],
      ],
    }],
  },
];

export const BUILDING_CATALOG = Object.freeze(templates.map(({ id, name, category, description, floors }) => Object.freeze({
  id, name, category, description, width: floors[0].rows[0].length, height: floors[0].rows.length, storeys: floors.length,
})));

const definitions = new Map(BUILDING_CATALOG.map(building => [building.id, building]));
const blueprints = new Map(templates.map(template => [template.id, template.floors]));

export const buildingType = id => definitions.get(id);

export function planBuilding(id, origin, rotation = 0) {
  const building = buildingType(id);
  if (!building || !Number.isSafeInteger(origin?.x) || !Number.isSafeInteger(origin?.y)
    || !Number.isInteger(rotation) || rotation < 0 || rotation > 3) return null;

  const { width, height } = building;
  const place = (x, y) => {
    const point = rotatePresetPoint({ x, y }, width, height, rotation);
    return { x: origin.x + point.x, y: origin.y + point.y };
  };
  const levels = blueprints.get(id).map(({ label, rows, entrance, objects }, level) => ({
    level, label,
    ...(entrance ? { entrance: place(...entrance) } : {}),
    tiles: rows.flatMap((row, y) => Array.from(row).flatMap((symbol, x) => (
      symbol === '.' ? [] : [{ ...place(x, y), ...terrain[symbol] }]
    ))),
    objects: objects.map(([type, x, y, source = {}]) => {
      const { rotation: orientation = 0, passageLevel, ...options } = structuredClone(source);
      const footprint = propTiles({ type, x, y, rotation: orientation }).map(point => place(point.x, point.y));
      return {
        type, x: Math.min(...footprint.map(point => point.x)), y: Math.min(...footprint.map(point => point.y)),
        rotation: (orientation + rotation) % 4, ...options,
        ...(passageLevel === undefined ? {} : { passage: { ...place(x, y), level: passageLevel } }),
      };
    }),
  }));
  return { id, ...presetSize(width, height, rotation), levels };
}
