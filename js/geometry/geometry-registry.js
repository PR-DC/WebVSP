/**
 * @file WebVSP geometry registry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { primitiveShapes } from './geometry-primitives.js';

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
 * Resolves editor tabs, localized menu labels and component type capabilities.
 */
class WEBVSP_GEOMETRY_REGISTRY {

  /**
   * Resolves the geometry definition.
   * @param {GeometryDefinitionInput} input
   * @returns {GeometryDefinition}
   */
  static resolveGeometryDefinition(input) {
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
  }

  /**
   * Returns the geometry definitions.
   * @returns {GeometryDefinition[]}
   */
  static getGeometryDefinitions() {
    return geometryDefinitions.slice();
  }

  /**
   * Returns the geometry definition.
   * @param {GeometryType} type
   * @returns {GeometryDefinition | null}
   */
  static getGeometryDefinition(type) {
    return geometryDefinitionByType[type] ?? null;
  }

  /**
   * Returns the addable geometry definitions.
   * @returns {boolean}
   */
  static getAddableGeometryDefinitions() {
    return geometryDefinitions.filter((def) => def.addable);
  }

  /**
   * Lists the editor tabs available to a component type.
   * @param {GeometryType} type
   * @returns {string[]}
   */
  static getGeometryTabs(type) {
    return geometryDefinitionByType[type]?.tabs ?? ['gen'];
  }

  /**
   * Returns the translation key for a component type.
   * @param {GeometryType} type
   * @returns {string}
   */
  static getGeometryLabelKey(type) {
    return geometryDefinitionByType[type]?.labelKey ?? type;
  }

  /**
   * Returns the localized menu key for a component type.
   * @param {GeometryType} type
   * @returns {string}
   */
  static getGeometryMenuLabelKey(type) {
    return geometryDefinitionByType[type]?.menuLabelKey ?? geometryDefinitionByType[type]?.labelKey ?? type;
  }

  /**
   * Returns the cross section geometry definitions.
   * @returns {boolean}
   */
  static getXSecGeometryDefinitions() {
    return geometryDefinitions.filter((def) => !!def.xsecKey);
  }
}

const { resolveGeometryDefinition } = WEBVSP_GEOMETRY_REGISTRY;

export const {
  getGeometryDefinitions,
  getGeometryDefinition,
  getAddableGeometryDefinitions,
  getGeometryTabs,
  getGeometryLabelKey,
  getGeometryMenuLabelKey,
  getXSecGeometryDefinitions
} = WEBVSP_GEOMETRY_REGISTRY;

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
    tabs: ['gen', 'xform', 'mass', 'design', 'sect', 'airfoil', 'control']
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
  ...primitiveShapes.map((type) => ({ type, tabs: ['gen', 'xform', 'mass', 'design'] })),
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
    tabs: ['gen', 'xform', 'mass', 'design', 'anthro', 'pose']
  },
  {
    type: 'image',
    tabs: ['gen', 'xform', 'image']
  },
  {
    type: 'boolean',
    addable: false,
    tabs: ['gen', 'xform', 'mass', 'design']
  },
  {
    type: 'external',
    addable: false,
    tabs: ['gen', 'xform', 'mass', 'design']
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
