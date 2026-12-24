/**
 * @file WebVSP geometry registry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./geometry-types.js').GeometryType} GeometryType */

/**
 * @typedef {object} GeometryDefinition
 * @property {GeometryType} type
 * @property {string} labelKey
 * @property {string} menuLabelKey
 * @property {boolean} addable
 * @property {string[]} tabs
 * @property {'fuselage' | 'bor'} [xsecKey]
 */

/**
 * @typedef {object} GeometryDefinitionInput
 * @property {GeometryType} type
 * @property {boolean} [addable]
 * @property {string} [labelKey]
 * @property {string} [menuLabelKey]
 * @property {string[]} tabs
 * @property {'fuselage' | 'bor'} [xsecKey]
 */

/**
 * @param {GeometryDefinitionInput} input
 * @returns {GeometryDefinition}
 */
const resolveGeometryDefinition = (input) => {
  const addable = input.addable ?? true;
  const labelKey = input.labelKey ?? `geom.${input.type}`;
  const menuLabelKey = input.menuLabelKey ?? (addable ? `geom.type.${input.type}` : labelKey);
  return {
    type: input.type,
    labelKey,
    menuLabelKey,
    addable,
    tabs: input.tabs,
    xsecKey: input.xsecKey
  };
};

/**
 * @type {GeometryDefinitionInput[]}
 */
const geometryDefinitionInputs = [
  {
    type: 'vehicle',
    addable: false,
    tabs: ['gen']
  },
  {
    type: 'wing',
    tabs: ['gen', 'xform', 'mass', 'sect', 'plan', 'airfoil']
  },
  {
    type: 'fuselage',
    tabs: ['gen', 'xform', 'mass', 'design', 'xsec', 'skinning'],
    xsecKey: 'fuselage'
  },
  {
    type: 'rocket-body',
    tabs: ['gen', 'xform', 'mass', 'design', 'xsec']
  },
  {
    type: 'box',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'cylinder',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'cone',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'disk',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'ellipsoid',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'pod',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'duct',
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'prop',
    tabs: ['gen', 'xform', 'mass', 'design', 'xsec', 'blade', 'modify', 'more']
  },
  {
    type: 'bor',
    tabs: ['gen', 'xform', 'mass', 'design', 'xsec'],
    xsecKey: 'bor'
  },
  {
    type: 'human',
    tabs: ['gen', 'xform', 'mass', 'anthro', 'pose']
  },
  {
    type: 'image',
    tabs: ['gen', 'xform', 'image']
  },
  {
    type: 'external',
    addable: false,
    tabs: ['gen', 'xform', 'mass']
  }
];

/**
 * @type {GeometryDefinition[]}
 */
const geometryDefinitions = geometryDefinitionInputs.map(resolveGeometryDefinition);

const geometryDefinitionByType = geometryDefinitions.reduce(
  (acc, def) => {
    acc[def.type] = def;
    return acc;
  },
  {}
);

export const getGeometryDefinitions = () => geometryDefinitions.slice();

/**
 * @param {GeometryType} type
 */
export const getGeometryDefinition = (type) => geometryDefinitionByType[type] ?? null;

export const getAddableGeometryDefinitions = () => geometryDefinitions.filter((def) => def.addable);

/**
 * @param {GeometryType} type
 */
export const getGeometryTabs = (type) => geometryDefinitionByType[type]?.tabs ?? ['gen'];

/**
 * @param {GeometryType} type
 */
export const getGeometryLabelKey = (type) => geometryDefinitionByType[type]?.labelKey ?? type;

/**
 * @param {GeometryType} type
 */
export const getGeometryMenuLabelKey = (type) =>
  geometryDefinitionByType[type]?.menuLabelKey ?? geometryDefinitionByType[type]?.labelKey ?? type;

export const getXSecGeometryDefinitions = () => geometryDefinitions.filter((def) => !!def.xsecKey);
