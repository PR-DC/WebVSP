import type { AppState } from "../state.js";
import type {
  AirfoilParams,
  AirfoilsState,
  BoxDesignParams,
  ConeDesignParams,
  DiskDesignParams,
  EllipsoidDesignParams,
  PodDesignParams,
  BorDesignParams,
  HumanAnthropometricParams,
  HumanPoseParams,
  DuctDesignParams,
  FuselageDesignParams,
  GeometryAppearance,
  MassProps,
  PropCurves,
  PropDesignParams,
  PropMoreParams,
  PropSection,
  PropSectionState,
  SkinControl,
  SkinSide,
  SkinningParams,
  WingSectionState,
  ImageGeometryData,
  ExternalGeometryData,
  WingParams,
  XSec,
  XSecState,
  WvspGeometryData,
  XFormParams
} from "../types.js";
import type { GeometryType } from "./geometry-types.js";
import type { createScene } from "../scene/scene.js";
import {
  allocateXSecId,
  cloneAirfoilDefaults,
  cloneAirfoilParams,
  cloneCrossSectionDefaults,
  cloneCrossSectionParams,
  cloneWingPlanDefaults,
  cloneBoxDesignDefaults,
  cloneConeDesignDefaults,
  cloneDiskDesignDefaults,
  cloneEllipsoidDesignDefaults,
  clonePodDesignDefaults,
  cloneBorDesignDefaults,
  cloneHumanAnthropometricDefaults,
  cloneHumanPoseDefaults,
  cloneDuctDesignDefaults,
  clonePropCurvesDefaults,
  clonePropDesignDefaults,
  clonePropMoreDefaults,
  cloneMassPropsDefaults,
  cloneFuselageDesignDefaults,
  cloneSkinningParams,
  cloneXSecState,
  cloneImageDefaults,
  cloneXformDefaults,
  cloneWingXformDefaults,
  createSectionState,
  createFuselageXSecState,
  createBorXSecState,
  createPropSectionState,
  createSeedAirfoilParams,
  createSkinningParams
} from "./geometry-defaults.js";
import { createDefaultAppearance, normalizeAppearance } from "./geometry-appearance.js";
import { clampNonNegativeOr, clampPositiveOr, clampRangeOr, getActiveItem } from "../helpers.js";

type Scene = ReturnType<typeof createScene>;

export const createGeometryState = (state: AppState, scene: Scene) => {
  const createXformDefaultsForEntry = (entry: WvspGeometryData): XFormParams =>
    entry.type === "wing" ? cloneWingXformDefaults() : cloneXformDefaults();

  const normalizeFinite = (value: number, fallback: number) =>
    Number.isFinite(value) ? value : fallback;
  const normalizePriority = (value: number, fallback: number) =>
    Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;

  const normalizeMassProps = (incoming?: MassProps | null): MassProps => {
    const defaults = cloneMassPropsDefaults();
    if (!incoming) {
      return defaults;
    }
    return {
      density: clampNonNegativeOr(incoming.density, defaults.density),
      massArea: clampNonNegativeOr(incoming.massArea, defaults.massArea),
      shell: !!incoming.shell,
      priority: normalizePriority(incoming.priority, defaults.priority),
      pointMass: clampNonNegativeOr(incoming.pointMass, defaults.pointMass),
      cgX: normalizeFinite(incoming.cgX, defaults.cgX),
      cgY: normalizeFinite(incoming.cgY, defaults.cgY),
      cgZ: normalizeFinite(incoming.cgZ, defaults.cgZ),
      ixx: clampNonNegativeOr(incoming.ixx, defaults.ixx),
      iyy: clampNonNegativeOr(incoming.iyy, defaults.iyy),
      izz: clampNonNegativeOr(incoming.izz, defaults.izz),
      ixy: normalizeFinite(incoming.ixy, defaults.ixy),
      ixz: normalizeFinite(incoming.ixz, defaults.ixz),
      iyz: normalizeFinite(incoming.iyz, defaults.iyz),
      mass: normalizeFinite(incoming.mass, defaults.mass),
      volume: normalizeFinite(incoming.volume, defaults.volume),
      area: normalizeFinite(incoming.area, defaults.area)
    };
  };

  const getGeometryEntry = (id: string): WvspGeometryData | null => {
    const entry = state.geometryById.get(id);
    if (!entry) {
      return null;
    }
    if (!entry.xform) {
      entry.xform = createXformDefaultsForEntry(entry);
    }
    entry.massProps = normalizeMassProps(entry.massProps ?? null);
    return entry;
  };

  const ensureGeometryEntry = (id: string, type?: GeometryType): WvspGeometryData => {
    const existing = getGeometryEntry(id);
    if (existing) {
      if (type) {
        existing.type = type;
      }
      return existing;
    }
    const created: WvspGeometryData = {
      type,
      xform: type === "wing" ? cloneWingXformDefaults() : cloneXformDefaults(),
      massProps: cloneMassPropsDefaults()
    };
    state.geometryById.set(id, created);
    return created;
  };

  const ensureEntryXform = (entry: WvspGeometryData): XFormParams => {
    if (!entry.xform) {
      entry.xform = createXformDefaultsForEntry(entry);
    }
    return entry.xform;
  };

  const entryInitializers: Partial<Record<GeometryType, (entry: WvspGeometryData) => void>> = {
    wing: (entry) => {
      if (!entry.wing) {
        const plan = cloneWingPlanDefaults();
        const sections = createSectionState(plan);
        const seed = createSeedAirfoilParams(plan);
        const desiredCount = Math.max(1, sections.sections.length) + 1;
        entry.wing = {
          plan,
          sections,
          airfoils: {
            sections: Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed)),
            activeIndex: 0
          }
        };
      } else {
        if (!entry.wing.plan) {
          entry.wing.plan = cloneWingPlanDefaults();
        }
        if (!entry.wing.sections) {
          entry.wing.sections = createSectionState(entry.wing.plan);
        }
        if (!entry.wing.airfoils) {
          const seed = createSeedAirfoilParams(entry.wing.plan);
          const desiredCount = Math.max(1, entry.wing.sections.sections.length) + 1;
          entry.wing.airfoils = {
            sections: Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed)),
            activeIndex: 0
          };
        }
      }
    },
    fuselage: (entry) => {
      if (!entry.fuselage) {
        entry.fuselage = {
          design: cloneFuselageDesignDefaults(),
          xsecs: createFuselageXSecState()
        };
      } else {
        if (!entry.fuselage.design) {
          entry.fuselage.design = cloneFuselageDesignDefaults();
        }
        if (!entry.fuselage.xsecs) {
          entry.fuselage.xsecs = createFuselageXSecState();
        }
      }
    },
    box: (entry) => {
      if (!entry.box) {
        entry.box = { design: cloneBoxDesignDefaults() };
      } else if (!entry.box.design) {
        entry.box.design = cloneBoxDesignDefaults();
      }
    },
    cone: (entry) => {
      if (!entry.cone) {
        entry.cone = { design: cloneConeDesignDefaults() };
      } else if (!entry.cone.design) {
        entry.cone.design = cloneConeDesignDefaults();
      }
    },
    disk: (entry) => {
      if (!entry.disk) {
        entry.disk = { design: cloneDiskDesignDefaults() };
      } else if (!entry.disk.design) {
        entry.disk.design = cloneDiskDesignDefaults();
      }
    },
    ellipsoid: (entry) => {
      if (!entry.ellipsoid) {
        entry.ellipsoid = { design: cloneEllipsoidDesignDefaults() };
      } else if (!entry.ellipsoid.design) {
        entry.ellipsoid.design = cloneEllipsoidDesignDefaults();
      }
    },
    pod: (entry) => {
      if (!entry.pod) {
        entry.pod = { design: clonePodDesignDefaults() };
      } else if (!entry.pod.design) {
        entry.pod.design = clonePodDesignDefaults();
      }
    },
    bor: (entry) => {
      if (!entry.bor) {
        entry.bor = {
          design: cloneBorDesignDefaults(),
          xsecs: createBorXSecState()
        };
      } else {
        if (!entry.bor.design) {
          entry.bor.design = cloneBorDesignDefaults();
        }
        if (!entry.bor.xsecs) {
          entry.bor.xsecs = createBorXSecState();
        }
      }
    },
    human: (entry) => {
      if (!entry.human) {
        entry.human = {
          anthropometric: cloneHumanAnthropometricDefaults(),
          pose: cloneHumanPoseDefaults()
        };
      } else {
        if (!entry.human.anthropometric) {
          entry.human.anthropometric = cloneHumanAnthropometricDefaults();
        }
        if (!entry.human.pose) {
          entry.human.pose = cloneHumanPoseDefaults();
        }
      }
    },
    duct: (entry) => {
      if (!entry.duct) {
        entry.duct = { design: cloneDuctDesignDefaults() };
      } else if (!entry.duct.design) {
        entry.duct.design = cloneDuctDesignDefaults();
      }
    },
    prop: (entry) => {
      if (!entry.prop) {
        entry.prop = {
          design: clonePropDesignDefaults(),
          curves: clonePropCurvesDefaults(),
          sections: createPropSectionState(),
          more: clonePropMoreDefaults()
        };
      } else {
        if (!entry.prop.design) {
          entry.prop.design = clonePropDesignDefaults();
        }
        if (!entry.prop.curves) {
          entry.prop.curves = clonePropCurvesDefaults();
        }
        if (!entry.prop.sections) {
          entry.prop.sections = createPropSectionState();
        }
        if (!entry.prop.more) {
          entry.prop.more = clonePropMoreDefaults();
        }
      }
    },
    image: (entry) => {
      if (!entry.image) {
        entry.image = cloneImageDefaults();
      }
    },
    external: () => {}
  };

  const ensureEntryForType = (id: string, type: GeometryType): WvspGeometryData => {
    const entry = ensureGeometryEntry(id, type);
    entry.type = type;
    entryInitializers[type]?.(entry);
    ensureEntryXform(entry);
    return entry;
  };

  const getEntryForType = (
    id: string,
    type: GeometryType,
    options?: { ensure?: boolean }
  ): WvspGeometryData | null => {
    const entry = state.geometryById.get(id);
    if (entry?.type && entry.type !== type) {
      return null;
    }
    if (options?.ensure === false) {
      return entry ?? null;
    }
    return ensureEntryForType(id, type);
  };

  const ensureExternalEntry = (id: string, payload?: ExternalGeometryData): WvspGeometryData => {
    const entry = ensureEntryForType(id, "external");
    if (payload) {
      entry.external = payload;
    }
    return entry;
  };

  const getWingSectionState = (id: string): WingSectionState | null => {
    const wingEntry = getEntryForType(id, "wing");
    const wing = wingEntry?.wing;
    if (!wing) {
      return null;
    }
    if (!wing.sections) {
      wing.sections = createSectionState(wing.plan ?? cloneWingPlanDefaults());
    }
    return wing.sections;
  };

  const getAirfoilCountForWing = (id: string): number => {
    const sectionState = getWingSectionState(id);
    const sectionCount = sectionState?.sections.length ?? 1;
    return Math.max(1, sectionCount) + 1;
  };

  const getWingAirfoilsState = (id: string): AirfoilsState | null => {
    const wingEntry = getEntryForType(id, "wing");
    const wing = wingEntry?.wing;
    const params = wing?.plan;
    if (!params) {
      return null;
    }
    const desiredCount = getAirfoilCountForWing(id);
    const existing = wing?.airfoils;
    if (!existing) {
      const seed = createSeedAirfoilParams(params);
      const sections = Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed));
      const created: AirfoilsState = { sections, activeIndex: 0 };
      if (wing) {
        wing.airfoils = created;
      }
      return created;
    }

    if (existing.sections.length < desiredCount) {
      const last = existing.sections[existing.sections.length - 1] ?? createSeedAirfoilParams(params);
      while (existing.sections.length < desiredCount) {
        existing.sections.push(cloneAirfoilParams(last));
      }
    } else if (existing.sections.length > desiredCount) {
      existing.sections = existing.sections.slice(0, desiredCount);
    }

    existing.activeIndex = Math.min(existing.activeIndex, Math.max(0, desiredCount - 1));
    return existing;
  };

  const getFuselageDesignParams = (id: string): FuselageDesignParams | null => {
    const entry = getEntryForType(id, "fuselage");
    return entry?.fuselage?.design ?? null;
  };

  const getBoxDesignParams = (id: string): BoxDesignParams | null => {
    const entry = getEntryForType(id, "box");
    return entry?.box?.design ?? null;
  };

  const getConeDesignParams = (id: string): ConeDesignParams | null => {
    const entry = getEntryForType(id, "cone");
    return entry?.cone?.design ?? null;
  };

  const getDiskDesignParams = (id: string): DiskDesignParams | null => {
    const entry = getEntryForType(id, "disk");
    return entry?.disk?.design ?? null;
  };

  const getEllipsoidDesignParams = (id: string): EllipsoidDesignParams | null => {
    const entry = getEntryForType(id, "ellipsoid");
    return entry?.ellipsoid?.design ?? null;
  };

  const getPodDesignParams = (id: string): PodDesignParams | null => {
    const entry = getEntryForType(id, "pod");
    return entry?.pod?.design ?? null;
  };

  const getBorDesignParams = (id: string): BorDesignParams | null => {
    const entry = getEntryForType(id, "bor");
    return entry?.bor?.design ?? null;
  };

  const getHumanAnthropometricParams = (id: string): HumanAnthropometricParams | null => {
    const entry = getEntryForType(id, "human");
    return entry?.human?.anthropometric ?? null;
  };

  const getHumanPoseParams = (id: string): HumanPoseParams | null => {
    const entry = getEntryForType(id, "human");
    return entry?.human?.pose ?? null;
  };

  const getDuctDesignParams = (id: string): DuctDesignParams | null => {
    const entry = getEntryForType(id, "duct");
    return entry?.duct?.design ?? null;
  };

  const getPropDesignParams = (id: string): PropDesignParams | null => {
    const entry = getEntryForType(id, "prop");
    return entry?.prop?.design ?? null;
  };

  const getPropCurves = (id: string): PropCurves | null => {
    const entry = getEntryForType(id, "prop");
    return entry?.prop?.curves ?? null;
  };

  const getPropSectionState = (id: string): PropSectionState | null => {
    const entry = getEntryForType(id, "prop");
    return entry?.prop?.sections ?? null;
  };

  const getPropMoreParams = (id: string): PropMoreParams | null => {
    const entry = getEntryForType(id, "prop");
    return entry?.prop?.more ?? null;
  };

  const getFuselageXSecState = (id: string): XSecState | null => {
    const entry = getEntryForType(id, "fuselage");
    return entry?.fuselage?.xsecs ?? null;
  };

  const getBorXSecState = (id: string): XSecState | null => {
    const entry = getEntryForType(id, "bor");
    return entry?.bor?.xsecs ?? null;
  };

  const getActiveXSec = (stateRef: XSecState): XSec => getActiveItem(stateRef);

  const normalizeXSec = (
    source: XSec,
    fallbackName: string,
    fallbackId?: string
  ): XSec => {
    const resolvedId = source.id || fallbackId || allocateXSecId().id;
    const clampOffset = (value: number) => Math.min(1, Math.max(-1, value));
    const yLoc = Number.isFinite(source.yLoc) ? clampOffset(source.yLoc) : 0;
    const zLoc = Number.isFinite(source.zLoc) ? clampOffset(source.zLoc) : 0;
    const shape = cloneCrossSectionParams({
      ...cloneCrossSectionDefaults(),
      ...(source.shape ?? {})
    });
    shape.width = Math.max(0, Number.isFinite(shape.width) ? shape.width : 0);
    shape.height = Math.max(0, Number.isFinite(shape.height) ? shape.height : 0);
    const normalizeControl = (control: SkinControl, fallback: SkinControl): SkinControl => ({
      angle: Number.isFinite(control.angle) ? control.angle : fallback.angle,
      slew: Number.isFinite(control.slew) ? control.slew : fallback.slew,
      strength: Number.isFinite(control.strength)
        ? Math.max(0, control.strength)
        : fallback.strength,
      curvature: Number.isFinite(control.curvature) ? control.curvature : fallback.curvature,
      angleSet: !!control.angleSet,
      slewSet: !!control.slewSet,
      strengthSet: !!control.strengthSet,
      curvatureSet: !!control.curvatureSet
    });
    const normalizeSide = (side: SkinSide, fallback: SkinSide): SkinSide => ({
      continuity: Number.isFinite(side.continuity)
        ? Math.min(2, Math.max(0, Math.round(side.continuity)))
        : fallback.continuity,
      left: normalizeControl(side.left, fallback.left),
      right: normalizeControl(side.right, fallback.right),
      equal: {
        angle: !!side.equal.angle,
        slew: !!side.equal.slew,
        strength: !!side.equal.strength,
        curvature: !!side.equal.curvature
      }
    });
    const fallbackSkin = createSkinningParams();
    const sourceSkin = source.skinning
      ? cloneSkinningParams(source.skinning)
      : cloneSkinningParams(fallbackSkin);
    const skinning: SkinningParams = {
      allSym: !!sourceSkin.allSym,
      tbSym: !!sourceSkin.tbSym,
      rlSym: !!sourceSkin.rlSym,
      top: normalizeSide(sourceSkin.top, fallbackSkin.top),
      right: normalizeSide(sourceSkin.right, fallbackSkin.right),
      bottom: normalizeSide(sourceSkin.bottom, fallbackSkin.bottom),
      left: normalizeSide(sourceSkin.left, fallbackSkin.left)
    };
    return {
      id: resolvedId,
      name: source.name || fallbackName,
      xLoc: Number.isFinite(source.xLoc) ? source.xLoc : 0,
      yLoc,
      zLoc,
      sectUTess: Math.max(1, Math.round(source.sectUTess || 16)),
      shape,
      skinning
    };
  };

  const normalizeFuselageXSecState = (incoming?: XSecState | null): XSecState => {
    if (!incoming || incoming.sections.length < 2) {
      return createFuselageXSecState();
    }

    const cloned = cloneXSecState(incoming);
    const sections = cloned.sections.map((section, index) =>
      normalizeXSec(section, section.name || `XSec ${index + 1}`, section.id)
    );

    if (sections.length >= 2) {
      sections[0].xLoc = 0;
      sections[sections.length - 1].xLoc = 1;
      for (let i = 1; i < sections.length - 1; i += 1) {
        const prev = sections[i - 1].xLoc;
        const next = sections[i + 1].xLoc;
        const clamped = Math.min(Math.max(sections[i].xLoc, prev), next);
        sections[i].xLoc = Number.isFinite(clamped) ? clamped : prev;
      }
    }

    const activeIndex = Math.min(
      Math.max(incoming.activeIndex ?? 0, 0),
      Math.max(0, sections.length - 1)
    );
    const clipboard = incoming.clipboard
      ? normalizeXSec(incoming.clipboard, incoming.clipboard.name || "XSec", incoming.clipboard.id)
      : null;

    return { sections, activeIndex, clipboard };
  };

  const normalizeBorXSecState = (incoming?: XSecState | null): XSecState => {
    if (!incoming || incoming.sections.length === 0) {
      return createBorXSecState();
    }
    const cloned = cloneXSecState(incoming);
    const base = cloned.sections[0] ?? createBorXSecState().sections[0];
    const normalized = normalizeXSec(base, base.name || "XSec 1", base.id);
    cloned.sections = [normalized];
    cloned.activeIndex = 0;
    cloned.clipboard = null;
    return cloned;
  };

  const removeIndexedSection = (
    stateRef: { sections: unknown[]; activeIndex: number } | null,
    index: number,
    minSections: number
  ) => {
    if (!stateRef || stateRef.sections.length <= minSections) {
      return;
    }
    const removeAt = Math.min(Math.max(index, 0), stateRef.sections.length - 1);
    stateRef.sections.splice(removeAt, 1);
    if (removeAt < stateRef.activeIndex) {
      stateRef.activeIndex -= 1;
    } else if (removeAt === stateRef.activeIndex && stateRef.activeIndex > 0) {
      stateRef.activeIndex -= 1;
    }
  };

  const insertFuselageXSec = (geomId: string, index: number, sourceIndex: number) => {
    const stateRef = getFuselageXSecState(geomId);
    if (!stateRef) {
      return;
    }
    const insertAt = Math.min(Math.max(index, 0), stateRef.sections.length);
    const sourceAt = Math.min(Math.max(sourceIndex, 0), stateRef.sections.length - 1);
    const source = stateRef.sections[sourceAt] ?? createFuselageXSecState().sections[0];
    const cloned = normalizeXSec(source, source.name || "XSec");
    const nextId = allocateXSecId().id;
    stateRef.sections.splice(insertAt, 0, {
      ...cloned,
      id: nextId,
      name: cloned.name
    });
    if (insertAt <= stateRef.activeIndex) {
      stateRef.activeIndex += 1;
    }
  };

  const removeFuselageXSec = (geomId: string, index: number) => {
    removeIndexedSection(getFuselageXSecState(geomId), index, 2);
  };

  const getImageParams = (id: string): ImageGeometryData | null => {
    const entry = getEntryForType(id, "image");
    return entry?.image ?? null;
  };

  const normalizeImageParams = (incoming?: ImageGeometryData | null): ImageGeometryData => {
    const defaults = cloneImageDefaults();
    if (!incoming) {
      return defaults;
    }
    const width = Number.isFinite(incoming.width) ? Math.max(0.1, incoming.width) : defaults.width;
    const height = Number.isFinite(incoming.height)
      ? Math.max(0.1, incoming.height)
      : defaults.height;
    const aspectCandidate =
      typeof incoming.imageAspect === "number" &&
      Number.isFinite(incoming.imageAspect) &&
      incoming.imageAspect > 0
        ? incoming.imageAspect
        : height > 0
          ? width / height
          : defaults.imageAspect;
    return {
      src: incoming.src ?? null,
      fileName: incoming.fileName ?? null,
      width,
      height,
      keepAspect: typeof incoming.keepAspect === "boolean" ? incoming.keepAspect : defaults.keepAspect,
      imageAspect: aspectCandidate ?? null
    };
  };

  const normalizeBoxDesignParams = (incoming?: BoxDesignParams | null): BoxDesignParams => {
    const defaults = cloneBoxDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    return {
      length: clampPositiveOr(incoming.length, defaults.length),
      breadth: clampPositiveOr(incoming.breadth, defaults.breadth),
      height: clampPositiveOr(incoming.height, defaults.height)
    };
  };

  const normalizeConeDesignParams = (incoming?: ConeDesignParams | null): ConeDesignParams => {
    const defaults = cloneConeDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    return {
      height: clampPositiveOr(incoming.height, defaults.height),
      diameter: clampPositiveOr(incoming.diameter, defaults.diameter)
    };
  };

  const normalizeDiskDesignParams = (incoming?: DiskDesignParams | null): DiskDesignParams => {
    const defaults = cloneDiskDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    return {
      diameter: clampPositiveOr(incoming.diameter, defaults.diameter)
    };
  };

  const normalizeEllipsoidDesignParams = (
    incoming?: EllipsoidDesignParams | null
  ): EllipsoidDesignParams => {
    const defaults = cloneEllipsoidDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    return {
      aRadius: clampPositiveOr(incoming.aRadius, defaults.aRadius),
      bRadius: clampPositiveOr(incoming.bRadius, defaults.bRadius),
      cRadius: clampPositiveOr(incoming.cRadius, defaults.cRadius)
    };
  };

  const normalizePodDesignParams = (incoming?: PodDesignParams | null): PodDesignParams => {
    const defaults = clonePodDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    const fineRatio = Number.isFinite(incoming.fineRatio) ? incoming.fineRatio : defaults.fineRatio;
    return {
      length: clampPositiveOr(incoming.length, defaults.length),
      fineRatio: Math.max(1, fineRatio)
    };
  };

  const normalizeBorDesignParams = (incoming?: BorDesignParams | null): BorDesignParams => {
    const defaults = cloneBorDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    const angle = Number.isFinite(incoming.angle) ? incoming.angle : defaults.angle;
    return {
      diameter: clampPositiveOr(incoming.diameter, defaults.diameter),
      angle: Math.min(180, Math.max(-180, angle))
    };
  };

  const humanLengthUnits: HumanAnthropometricParams["lengthUnit"][] = [
    "mm",
    "cm",
    "m",
    "in",
    "ft",
    "yd"
  ];
  const lengthUnitToMm: Record<HumanAnthropometricParams["lengthUnit"], number> = {
    mm: 1,
    cm: 10,
    m: 1000,
    in: 25.4,
    ft: 304.8,
    yd: 914.4
  };
  const convertLength = (
    value: number,
    from: HumanAnthropometricParams["lengthUnit"],
    to: HumanAnthropometricParams["lengthUnit"]
  ) => value * (lengthUnitToMm[from] / lengthUnitToMm[to]);
  const humanMassUnits: HumanAnthropometricParams["massUnit"][] = [
    "g",
    "kg",
    "tonne",
    "lbm",
    "slug",
    "lbfsec2in"
  ];
  const humanGenders: HumanAnthropometricParams["gender"][] = ["male", "female"];
  const humanPresets: HumanPoseParams["presetPose"][] = ["standing", "sitting"];

  const normalizeHumanAnthropometricParams = (
    incoming?: HumanAnthropometricParams | null
  ): HumanAnthropometricParams => {
    const defaults = cloneHumanAnthropometricDefaults();
    if (!incoming) {
      return defaults;
    }
    const lengthUnit = humanLengthUnits.includes(incoming.lengthUnit)
      ? incoming.lengthUnit
      : defaults.lengthUnit;
    const massUnit = humanMassUnits.includes(incoming.massUnit)
      ? incoming.massUnit
      : defaults.massUnit;
    const gender = humanGenders.includes(incoming.gender) ? incoming.gender : defaults.gender;
    const statureDefault = convertLength(1755, "mm", lengthUnit);
    const statureMin = convertLength(1500, "mm", lengthUnit);
    const statureMax = convertLength(2000, "mm", lengthUnit);
    return {
      lengthUnit,
      massUnit,
      gender,
      stature: clampRangeOr(incoming.stature, statureMin, statureMax, statureDefault),
      staturePct: clampRangeOr(incoming.staturePct, 0.05, 0.95, defaults.staturePct),
      bmi: clampRangeOr(incoming.bmi, 16, 55, defaults.bmi),
      bmiPct: clampRangeOr(incoming.bmiPct, 0.05, 0.95, defaults.bmiPct),
      mass: clampRangeOr(incoming.mass, 0, 1.0e6, defaults.mass),
      volume: clampRangeOr(incoming.volume, 0, 1.0e12, defaults.volume),
      autoDensity: !!incoming.autoDensity,
      age: clampRangeOr(incoming.age, 18, 80, defaults.age),
      sitFrac: clampRangeOr(incoming.sitFrac, 0.4, 0.6, defaults.sitFrac),
      showSkeleton: !!incoming.showSkeleton
    };
  };

  const normalizeHumanPoseParams = (incoming?: HumanPoseParams | null): HumanPoseParams => {
    const defaults = cloneHumanPoseDefaults();
    if (!incoming) {
      return defaults;
    }
    const presetPose = humanPresets.includes(incoming.presetPose)
      ? incoming.presetPose
      : defaults.presetPose;
    const rlSym = !!incoming.rlSym;
    const normalized: HumanPoseParams = {
      presetPose,
      rlSym,
      wristRt: clampRangeOr(incoming.wristRt, -90, 90, defaults.wristRt),
      forearmRt: clampRangeOr(incoming.forearmRt, -90, 90, defaults.forearmRt),
      elbowRt: clampRangeOr(incoming.elbowRt, 0, 150, defaults.elbowRt),
      shoulderAbadRt: clampRangeOr(incoming.shoulderAbadRt, -40, 170, defaults.shoulderAbadRt),
      shoulderFeRt: clampRangeOr(incoming.shoulderFeRt, -30, 180, defaults.shoulderFeRt),
      shoulderIeRt: clampRangeOr(incoming.shoulderIeRt, -30, 100, defaults.shoulderIeRt),
      hipAbadRt: clampRangeOr(incoming.hipAbadRt, -45, 45, defaults.hipAbadRt),
      hipFeRt: clampRangeOr(incoming.hipFeRt, -15, 130, defaults.hipFeRt),
      kneeRt: clampRangeOr(incoming.kneeRt, 0, 140, defaults.kneeRt),
      ankleRt: clampRangeOr(incoming.ankleRt, -15, 15, defaults.ankleRt),
      wristLt: clampRangeOr(incoming.wristLt, -90, 90, defaults.wristLt),
      forearmLt: clampRangeOr(incoming.forearmLt, -90, 90, defaults.forearmLt),
      elbowLt: clampRangeOr(incoming.elbowLt, 0, 150, defaults.elbowLt),
      shoulderAbadLt: clampRangeOr(incoming.shoulderAbadLt, -40, 170, defaults.shoulderAbadLt),
      shoulderFeLt: clampRangeOr(incoming.shoulderFeLt, -30, 180, defaults.shoulderFeLt),
      shoulderIeLt: clampRangeOr(incoming.shoulderIeLt, -30, 100, defaults.shoulderIeLt),
      hipAbadLt: clampRangeOr(incoming.hipAbadLt, -45, 45, defaults.hipAbadLt),
      hipFeLt: clampRangeOr(incoming.hipFeLt, -15, 130, defaults.hipFeLt),
      kneeLt: clampRangeOr(incoming.kneeLt, 0, 140, defaults.kneeLt),
      ankleLt: clampRangeOr(incoming.ankleLt, -15, 15, defaults.ankleLt),
      back: clampRangeOr(incoming.back, -15, 45, defaults.back),
      waist: clampRangeOr(incoming.waist, -15, 45, defaults.waist),
      nod: clampRangeOr(incoming.nod, -40, 50, defaults.nod),
      rotateHead: clampRangeOr(incoming.rotateHead, -80, 80, defaults.rotateHead)
    };
    if (rlSym) {
      normalized.wristLt = normalized.wristRt;
      normalized.forearmLt = normalized.forearmRt;
      normalized.elbowLt = normalized.elbowRt;
      normalized.shoulderAbadLt = normalized.shoulderAbadRt;
      normalized.shoulderFeLt = normalized.shoulderFeRt;
      normalized.shoulderIeLt = normalized.shoulderIeRt;
      normalized.hipAbadLt = normalized.hipAbadRt;
      normalized.hipFeLt = normalized.hipFeRt;
      normalized.kneeLt = normalized.kneeRt;
      normalized.ankleLt = normalized.ankleRt;
    }
    return normalized;
  };

  const normalizeDuctDesignParams = (
    incoming?: DuctDesignParams | null
  ): DuctDesignParams => {
    const defaults = cloneDuctDesignDefaults();
    if (!incoming) {
      return defaults;
    }
    const spine = incoming.spine ?? defaults.spine;
    const width = clampPositiveOr(spine.width, defaults.spine.width);
    const height = clampPositiveOr(spine.height, defaults.spine.height);
    const shape = clampRangeOr(Number(spine.shape), -1, 1, defaults.spine.shape);

    const airfoil = incoming.airfoil ?? defaults.airfoil;
    const chord = clampPositiveOr(airfoil.chord, defaults.airfoil.chord);
    const thickness = Number.isFinite(airfoil.thickness)
      ? Math.max(0, airfoil.thickness)
      : defaults.airfoil.thickness;
    const camber = Number.isFinite(airfoil.camber)
      ? airfoil.camber
      : defaults.airfoil.camber;
    const camberLoc = Number.isFinite(airfoil.camberLoc)
      ? Math.min(1, Math.max(0, airfoil.camberLoc))
      : defaults.airfoil.camberLoc;
    const invert = !!airfoil.invert;
    const chordDivs = Number.isFinite(incoming.chordDivs)
      ? Math.max(4, Math.round(incoming.chordDivs))
      : defaults.chordDivs;

    return {
      spine: { width, height, shape },
      airfoil: { chord, thickness, camber, camberLoc, invert },
      chordDivs
    };
  };

  const requireFinite = (value: number, label: string) => {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid prop ${label}`);
    }
    return value;
  };
  const requireRange = (value: number, min: number, max: number, label: string) => {
    const finite = requireFinite(value, label);
    if (finite < min || finite > max) {
      throw new Error(`Prop ${label} out of range`);
    }
    return finite;
  };
  const requireMin = (value: number, min: number, label: string) => {
    const finite = requireFinite(value, label);
    if (finite < min) {
      throw new Error(`Prop ${label} below ${min}`);
    }
    return finite;
  };
  const requireInteger = (value: number, label: string) => {
    const finite = requireFinite(value, label);
    if (!Number.isInteger(finite)) {
      throw new Error(`Invalid prop ${label}`);
    }
    return finite;
  };
  const requireBoolean = (value: boolean, label: string) => {
    if (typeof value !== "boolean") {
      throw new Error(`Invalid prop ${label}`);
    }
    return value;
  };

  const normalizePropDesignParams = (
    incoming?: PropDesignParams | null
  ): PropDesignParams => {
    if (!incoming) {
      throw new Error("Missing prop design params");
    }
    const requirePropMode = (value: PropDesignParams["propMode"]) => {
      if (value !== "disk" && value !== "both" && value !== "blades") {
        throw new Error("Invalid prop mode");
      }
      return value;
    };
    const diameter = requireMin(incoming.diameter, 0.1, "diameter");
    const numBlades = requireMin(Math.round(requireFinite(incoming.numBlades, "numBlades")), 1, "numBlades");
    const rotate = requireFinite(incoming.rotate, "rotate");
    const beta34 = requireFinite(incoming.beta34, "beta34");
    const feather = requireFinite(incoming.feather, "feather");
    const useBeta34 = requireBoolean(incoming.useBeta34, "useBeta34");
    const precone = requireFinite(incoming.precone, "precone");
    const construct = requireRange(incoming.construct, 0, 1, "construct");
    const featherAxis = requireFinite(incoming.featherAxis, "featherAxis");
    const featherOffset = requireFinite(incoming.featherOffset, "featherOffset");
    const reverse = requireBoolean(incoming.reverse, "reverse");
    const cylindricalSections = requireBoolean(incoming.cylindricalSections, "cylindricalSections");
    const propMode = requirePropMode(incoming.propMode);
    const afLimit = requireRange(incoming.afLimit, 0, 1, "afLimit");
    const chordDivs = requireMin(Math.round(requireFinite(incoming.chordDivs, "chordDivs")), 4, "chordDivs");
    return {
      diameter,
      numBlades,
      rotate,
      beta34,
      feather,
      useBeta34,
      precone,
      construct,
      featherAxis,
      featherOffset,
      reverse,
      cylindricalSections,
      propMode,
      afLimit,
      chordDivs
    };
  };

  const normalizePropCurve = (
    incoming: PropCurves["chord"] | undefined
  ): PropCurves["chord"] => {
    if (!incoming || !Array.isArray(incoming.points) || incoming.points.length < 2) {
      throw new Error("Prop curve requires at least 2 points");
    }
    const type = incoming.type;
    if (
      type !== "linear" &&
      type !== "pchip" &&
      type !== "cedit" &&
      type !== "approx_cedit"
    ) {
      throw new Error("Invalid prop curve type");
    }
    const points = incoming.points
      .map((point, index) => ({
        r: requireRange(point.r, 0, 1, `curve.r[${index}]`),
        value: requireFinite(point.value, `curve.value[${index}]`)
      }))
      .sort((a, b) => a.r - b.r);
    if (points.length < 2) {
      throw new Error("Prop curve requires at least 2 points");
    }
    return { type, points };
  };

  const normalizePropCurves = (
    incoming?: PropCurves | null
  ): PropCurves => {
    if (!incoming) {
      throw new Error("Missing prop curves");
    }
    return {
      chord: normalizePropCurve(incoming.chord),
      twist: normalizePropCurve(incoming.twist),
      rake: normalizePropCurve(incoming.rake),
      skew: normalizePropCurve(incoming.skew),
      sweep: normalizePropCurve(incoming.sweep),
      axial: normalizePropCurve(incoming.axial),
      tangential: normalizePropCurve(incoming.tangential),
      thickness: normalizePropCurve(incoming.thickness),
      cli: normalizePropCurve(incoming.cli)
    };
  };

  const normalizePropSection = (source: PropSection): PropSection => {
    if (!source.id) {
      throw new Error("Missing prop section id");
    }
    if (typeof source.name !== "string") {
      throw new Error("Missing prop section name");
    }
    if (!source.airfoil) {
      throw new Error("Missing prop section airfoil");
    }
    if (!source.transform) {
      throw new Error("Missing prop section transform");
    }
    const radiusFrac = requireRange(source.radiusFrac, 0, 1, "section.radiusFrac");
    const sectUTess = requireMin(requireInteger(source.sectUTess, "section.sectUTess"), 1, "section.sectUTess");
    const airfoil = cloneAirfoilParams(source.airfoil);
    const transform = source.transform;
    return {
      id: source.id,
      name: source.name,
      radiusFrac,
      sectUTess,
      airfoil,
      transform: {
        deltaX: requireFinite(transform.deltaX, "section.transform.deltaX"),
        deltaY: requireFinite(transform.deltaY, "section.transform.deltaY"),
        theta: requireFinite(transform.theta, "section.transform.theta"),
        scale: requireMin(transform.scale, 0.01, "section.transform.scale"),
        shiftLE: requireFinite(transform.shiftLE, "section.transform.shiftLE")
      }
    };
  };

  const normalizePropSectionState = (
    incoming?: PropSectionState | null
  ): PropSectionState => {
    if (!incoming || !Array.isArray(incoming.sections) || incoming.sections.length < 2) {
      throw new Error("Prop section state requires at least 2 sections");
    }
    const sections = incoming.sections.map((section) => normalizePropSection(section));
    for (let i = 1; i < sections.length; i += 1) {
      if (sections[i].radiusFrac < sections[i - 1].radiusFrac) {
        throw new Error("Prop sections must be sorted by radius");
      }
    }
    const activeIndex = requireInteger(incoming.activeIndex, "section.activeIndex");
    if (activeIndex < 0 || activeIndex >= sections.length) {
      throw new Error("Prop section activeIndex out of range");
    }
    const clipboard = incoming.clipboard
      ? normalizePropSection(incoming.clipboard)
      : null;
    return { sections, activeIndex, clipboard };
  };

  const normalizePropMoreParams = (incoming?: PropMoreParams | null): PropMoreParams => {
    if (!incoming) {
      throw new Error("Missing prop more params");
    }
    return {
      foldAngle: requireFinite(incoming.foldAngle, "more.foldAngle"),
      radFoldAxis: requireRange(incoming.radFoldAxis, 0, 1, "more.radFoldAxis"),
      axialFoldAxis: requireRange(incoming.axialFoldAxis, -1, 1, "more.axialFoldAxis"),
      offsetFoldAxis: requireRange(incoming.offsetFoldAxis, -1, 1, "more.offsetFoldAxis"),
      azimuthFoldDir: requireRange(incoming.azimuthFoldDir, -90, 90, "more.azimuthFoldDir"),
      elevationFoldDir: requireRange(incoming.elevationFoldDir, -90, 90, "more.elevationFoldDir")
    };
  };

  const getExternalParams = (id: string): ExternalGeometryData | null => {
    const entry = getEntryForType(id, "external", { ensure: false });
    return entry?.external ?? null;
  };

  const normalizeExternalParams = (
    incoming?: ExternalGeometryData | null
  ): ExternalGeometryData => {
    if (!incoming) {
      return { format: "stl", fileName: null, positions: [], indices: [] };
    }
    const format = incoming.format === "glb" ? "glb" : "stl";
    const positions = Array.isArray(incoming.positions) ? incoming.positions : [];
    const indices = Array.isArray(incoming.indices) ? incoming.indices : [];
    return {
      format,
      fileName: incoming.fileName ?? null,
      positions,
      indices
    };
  };

  const getActiveWingAirfoil = (stateRef: AirfoilsState): AirfoilParams =>
    stateRef.sections[Math.min(Math.max(stateRef.activeIndex, 0), stateRef.sections.length - 1)];

  const getAppearance = (id: string): GeometryAppearance | null => {
    const entry = ensureGeometryEntry(id);
    if (entry.appearance) {
      return entry.appearance;
    }
    const created = createDefaultAppearance();
    entry.appearance = created;
    return created;
  };

  const normalizeAppearanceState = (incoming?: GeometryAppearance | null): GeometryAppearance =>
    normalizeAppearance(incoming);

  const getMassProps = (id: string): MassProps | null => {
    const entry = ensureGeometryEntry(id);
    entry.massProps = normalizeMassProps(entry.massProps ?? null);
    return entry.massProps;
  };

  const normalizeWingAirfoilsState = (
    params: WingParams,
    sectionState: WingSectionState,
    incoming?: AirfoilsState | null
  ): AirfoilsState => {
    const desiredCount = Math.max(1, sectionState.sections.length) + 1;
    let sections = (incoming?.sections ?? []).map((section) => cloneAirfoilParams(section));
    if (sections.length === 0) {
      const seed = createSeedAirfoilParams(params);
      sections = Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed));
    } else if (sections.length < desiredCount) {
      const last = sections[sections.length - 1] ?? createSeedAirfoilParams(params);
      while (sections.length < desiredCount) {
        sections.push(cloneAirfoilParams(last));
      }
    } else if (sections.length > desiredCount) {
      sections = sections.slice(0, desiredCount);
    }

    const nextIndex = Math.min(Math.max(incoming?.activeIndex ?? 0, 0), sections.length - 1);
    return { sections, activeIndex: nextIndex };
  };

  const insertWingAirfoil = (geomId: string, index: number, sourceIndex: number) => {
    const stateRef = getWingAirfoilsState(geomId);
    if (!stateRef) {
      return;
    }
    const insertAt = Math.min(Math.max(index, 0), stateRef.sections.length);
    const sourceAt = Math.min(Math.max(sourceIndex, 0), stateRef.sections.length - 1);
    const source = stateRef.sections[sourceAt] ?? cloneAirfoilDefaults();
    stateRef.sections.splice(insertAt, 0, cloneAirfoilParams(source));
    if (insertAt <= stateRef.activeIndex) {
      stateRef.activeIndex += 1;
    }
  };

  const removeWingAirfoil = (geomId: string, index: number) => {
    removeIndexedSection(getWingAirfoilsState(geomId), index, 2);
  };

  const removeGeometry = (id: string) => {
    scene.removeGeometry(id);
    state.geometryById.delete(id);
    if (state.activeGeometryId === id) {
      state.activeGeometryId = null;
      scene.setSelection(null);
      state.lastSectionIndex = null;
    }
    scene.updateStatsMesh();
  };

  const clearAllGeometry = () => {
    const ids = Array.from(state.geometryById.keys());
    ids.forEach((id) => removeGeometry(id));
    state.geometryById.clear();
    state.lastTabByNode.clear();
    state.activeGeometryId = null;
    state.activeNodeId = null;
    state.lastSectionIndex = null;
    scene.setSelection(null);
    scene.updateStatsMesh();
  };

  return {
    getGeometryEntry,
    getWingSectionState,
    getWingAirfoilsState,
    getActiveWingAirfoil,
    getFuselageDesignParams,
    getBoxDesignParams,
    getConeDesignParams,
    getDiskDesignParams,
    getEllipsoidDesignParams,
    getPodDesignParams,
    getBorDesignParams,
    getHumanAnthropometricParams,
    getHumanPoseParams,
    getDuctDesignParams,
    getPropDesignParams,
    getPropCurves,
    getPropSectionState,
    getPropMoreParams,
    getFuselageXSecState,
    getBorXSecState,
    getActiveXSec,
    normalizeFuselageXSecState,
    normalizeBorXSecState,
    insertFuselageXSec,
    removeFuselageXSec,
    getImageParams,
    normalizeImageParams,
    normalizeBoxDesignParams,
    normalizeConeDesignParams,
    normalizeDiskDesignParams,
    normalizeEllipsoidDesignParams,
    normalizePodDesignParams,
    normalizeBorDesignParams,
    normalizeHumanAnthropometricParams,
    normalizeHumanPoseParams,
    normalizeDuctDesignParams,
    normalizePropDesignParams,
    normalizePropCurves,
    normalizePropSectionState,
    normalizePropMoreParams,
    getExternalParams,
    normalizeExternalParams,
    getAppearance,
    normalizeAppearanceState,
    getMassProps,
    normalizeMassProps,
    normalizeWingAirfoilsState,
    insertWingAirfoil,
    removeWingAirfoil,
    ensureExternalEntry,
    getXform: (id: string) => {
      const entry = getGeometryEntry(id);
      if (!entry) {
        return null;
      }
      return ensureEntryXform(entry);
    },
    ensureXform: (id: string) => ensureEntryXform(ensureGeometryEntry(id)),
    removeGeometry,
    clearAllGeometry
  };
};




