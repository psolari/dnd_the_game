// Original backgrounds for Tablebound. The optional purse replaces the
// background package only. Class suggested equipment is tracked separately.
export const tableboundBackgrounds = [
  {
    id: 'border-courier', name: 'Border Courier', description: 'Carry sealed dispatches across disputed borders.',
    abilityOptions: ['dex', 'con', 'wis'], featId: 'alert', skills: ['perception', 'survival'],
    tools: ['cartographer-tools'], gear: ['cartographer-tools', 'case-map-or-scroll', 'rations', 'bedroll'],
  },
  {
    id: 'field-apothecary', name: 'Field Apothecary', description: 'Recognise useful plants and tend travellers far from town.',
    abilityOptions: ['con', 'int', 'wis'], featId: 'healer', skills: ['medicine', 'nature'],
    tools: ['herbalism-kit'], gear: ['herbalism-kit', 'healers-kit', 'waterskin', 'rations'],
  },
  {
    id: 'forge-apprentice', name: 'Forge Apprentice', description: 'Keep a busy forge running and learn to work metal by hand.',
    abilityOptions: ['str', 'con', 'int'], featId: 'crafter', skills: ['athletics', 'investigation'],
    tools: ['smiths-tools'], gear: ['smiths-tools', 'light-hammer', 'torch', 'rope'],
  },
  {
    id: 'market-mediator', name: 'Market Mediator', description: 'Settle disputes and keep business moving on market day.',
    abilityOptions: ['int', 'wis', 'cha'], featId: 'skilled', skills: ['insight', 'persuasion'],
    tools: ['calligraphers-supplies'], gear: ['calligraphers-supplies', 'paper', 'ink', 'ink-pen'],
  },
  {
    id: 'harbor-lookout', name: 'Harbor Lookout', description: 'Watch for unfamiliar ships from the seawall after dark.',
    abilityOptions: ['str', 'dex', 'wis'], featId: 'lucky', skills: ['athletics', 'perception'],
    tools: ['carpenters-tools'], gear: ['carpenters-tools', 'lantern-hooded', 'oil', 'rope'],
  },
  {
    id: 'festival-tumbler', name: 'Festival Tumbler', description: 'Travel from fair to fair with a troupe of performers.',
    abilityOptions: ['dex', 'con', 'cha'], featId: 'musician', skills: ['acrobatics', 'performance'],
    tools: ['flute'], gear: ['flute', 'costume', 'bell', 'bedroll'],
  },
];
