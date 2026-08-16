/**
 * @file WebVSP geometry registry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { GeometryType } from './geometry-types.js';

export type GeometryDefinition = {
  type: GeometryType;
  labelKey: string;
  menuLabelKey: string;
  addable: boolean;
  tabs: string[];
  xsecKey?: 'fuselage' | 'bor';
};

type GeometryDefinitionInput = {
  type: GeometryType;
  addable?: boolean;
  labelKey?: string;
  menuLabelKey?: string;
  tabs: string[];
  xsecKey?: 'fuselage' | 'bor';
};

const resolveGeometryDefinition = (input: GeometryDefinitionInput): GeometryDefinition => {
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

const geometryDefinitionInputs: GeometryDefinitionInput[] = [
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
    type: 'box',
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

const geometryDefinitions: GeometryDefinition[] = geometryDefinitionInputs.map(resolveGeometryDefinition);

const geometryDefinitionByType = geometryDefinitions.reduce<Partial<Record<GeometryType, GeometryDefinition>>>(
  (acc, def) => {
    acc[def.type] = def;
    return acc;
  },
  {}
);

export const getGeometryDefinitions = () => geometryDefinitions.slice();

export const getGeometryDefinition = (type: GeometryType) => geometryDefinitionByType[type] ?? null;

export const getAddableGeometryDefinitions = () => geometryDefinitions.filter((def) => def.addable);

export const getGeometryTabs = (type: GeometryType) => geometryDefinitionByType[type]?.tabs ?? ['gen'];

export const getGeometryLabelKey = (type: GeometryType) => geometryDefinitionByType[type]?.labelKey ?? type;

export const getGeometryMenuLabelKey = (type: GeometryType) =>
  geometryDefinitionByType[type]?.menuLabelKey ?? geometryDefinitionByType[type]?.labelKey ?? type;

export const getXSecGeometryDefinitions = () => geometryDefinitions.filter((def) => !!def.xsecKey);
