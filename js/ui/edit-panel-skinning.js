/**
 * @file WebVSP edit panel skinning module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/** @typedef {import('../types.js').SkinSide} SkinSide */

/** @typedef {import('../types.js').SkinningParams} SkinningParams */

/** @typedef {import('../types.js').XSecState} XSecState */
import { applyTranslations } from '../i18n.js';
import { normalizeSkinningParams } from '../geometry/geometry-skinning.js';
import { bindNumberInputCommit, bindRangePair, clampIndexForState, getXSecBoxIndex } from '../helpers.js';

const sides = [
  { key: 'top', label: 'skin.top' },
  { key: 'right', label: 'panel.rightSide' },
  { key: 'bottom', label: 'skin.bottom' },
  { key: 'left', label: 'panel.leftSide' }
];

const props = [
  { key: 'angle', label: 'field.angle', step: '0.1', min: '-90', max: '90' },
  { key: 'slew', label: 'skin.slew', step: '0.1', min: '-90', max: '90' },
  { key: 'strength', label: 'skin.strength', step: '0.01', min: '0', max: '5' },
  { key: 'curvature', label: 'skin.curvature', step: '0.01', min: '-5', max: '5' }
];

/**
 * @typedef {Extract<keyof SkinSide['left'], `${string}Set`>} SkinSetKey
 */

/**
 * Connects loft continuity, tangency and curvature controls to section data.
 */
class WEBVSP_EDIT_PANEL_SKINNING {

  /**
   * Selects the property key used for the current skinning constraint.
   * @param {(typeof props)[number]['key']} key
   * @returns {SkinSetKey}
   */
  static getSetKey(key) {
    return `${key}Set`;
  }

  /**
   * Returns the skin panel.
   * @returns {HTMLElement | null}
   */
  static getSkinPanel() {
    return document.getElementById('skinning-panel');
  }

  /**
   * Builds the skinning panel.
   * @returns {void}
   */
  static buildSkinningPanel() {
    const panel = getSkinPanel();
    if(!panel) {
      return;
    }
    const headerCells = `
    <div class="skinning-grid-head"></div>
    <div class="skinning-grid-head" data-i18n="skin.lSet">L Set</div>
    <div class="skinning-grid-head" data-i18n="skin.lVal">L Val</div>
    <div class="skinning-grid-head" data-i18n="skin.eq">Eq</div>
    <div class="skinning-grid-head" data-i18n="skin.rSet">R Set</div>
    <div class="skinning-grid-head" data-i18n="skin.rVal">R Val</div>
  `;

    /**
     * @param {string} sideKey
     * @param {string} label
     */
    const buildSide = (sideKey, label) => {
      const rows = props
        .map((prop) => {
          const base = `skin-${sideKey}-${prop.key}`;
          return `
          <div class="skinning-grid-label" data-i18n="${prop.label}"></div>
          <input id="${base}-l-set" type="checkbox" />
          <input id="${base}-l" type="number" step="${prop.step}" min="${prop.min}" max="${prop.max}" />
          <input id="${base}-eq" type="checkbox" />
          <input id="${base}-r-set" type="checkbox" />
          <input id="${base}-r" type="number" step="${prop.step}" min="${prop.min}" max="${prop.max}" />
        `;
        })
        .join('');
      return `
      <div class="skinning-section" data-side="${sideKey}">
        <div class="skinning-section-header">
          <div class="skinning-section-title" data-i18n="${label}"></div>
          <label class="skinning-continuity">
            <span data-i18n="skin.continuity">Continuity</span>
            <select id="skin-${sideKey}-cont">
              <option value="0">C0</option>
              <option value="1">C1</option>
              <option value="2">C2</option>
            </select>
          </label>
        </div>
        <div class="skinning-grid">
          ${headerCells}
          ${rows}
        </div>
      </div>
    `;
    };

    panel.innerHTML = `
    <div class="skinning-panel">
      <div class="slider-row">
        <div class="slider-label"><span data-i18n="field.section">Section</span></div>
        <div class="slider-controls">
          <input id="skin-index-range" type="range" min="1" max="1" step="1" />
          <input id="skin-index" type="number" min="1" step="1" />
        </div>
      </div>
      <div class="field">
        <label data-i18n="field.numXSecs">Num XSecs</label>
        <div class="field-output" id="skin-count">-</div>
      </div>
      <div class="panel-title" data-i18n="panel.symmetry">Symmetry</div>
      <div class="toggle-row">
        <label><input id="skin-all-sym" type="checkbox" /><span data-i18n="skin.all">All Sym</span></label>
        <label><input id="skin-tb-sym" type="checkbox" /><span data-i18n="skin.vertical">T/B Sym</span></label>
        <label><input id="skin-rl-sym" type="checkbox" /><span data-i18n="skin.horizontal">R/L Sym</span></label>
      </div>
      ${sides.map((side) => buildSide(side.key, side.label)).join('')}
    </div>
  `;
    applyTranslations(panel);
  }

  /**
   * Looks up the requested side of the current section’s skinning data.
   * @param {SkinningParams} skin
   * @param {(typeof sides)[number]['key']} key
   * @returns {SkinSide}
   */
  static getSide(skin, key) {
    return skin[key];
  }

  /**
   * Binds the skinning controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @returns {object}
   */
  static createEditPanelSkinning(state, geometry, scene) {
    buildSkinningPanel();

    /**
     * @type {XSecSync | null}
     */
    let xsecSync = null;

    const isSkinningTabActive = () =>
      document.body.dataset.activeEditorTab === 'skinning' && document.body.dataset.editorOpen !== 'false';
    const isXSecTabActive = () =>
      document.body.dataset.activeEditorTab === 'xsec' && document.body.dataset.editorOpen !== 'false';

    /**
     * @param {boolean} enabled
     */
    const updateSectionHighlights = (enabled) => {
      if(!state.activeGeometryId) {
        return;
      }
      const xsecState = geometry.getFuselageXSecState(state.activeGeometryId);
      if(!xsecState) {
        return;
      }
      if(enabled) {
        scene.setSectionHighlight(state.activeGeometryId, xsecState.activeIndex, true);
        scene.setSectionBoxHighlight(state.activeGeometryId, getXSecBoxIndex(xsecState), true);
        scene.setSkinningGuidesVisible(state.activeGeometryId, true);
        return;
      }
      if(isXSecTabActive()) {
        scene.setSkinningGuidesVisible(state.activeGeometryId, false);
        return;
      }
      scene.setSectionHighlight(state.activeGeometryId, xsecState.activeIndex, false);
      scene.setSectionBoxHighlight(state.activeGeometryId, getXSecBoxIndex(xsecState), false);
      scene.setSkinningGuidesVisible(state.activeGeometryId, false);
    };

    const getActiveXSecState = () => {
      if(!state.activeGeometryId) {
        return null;
      }
      return geometry.getFuselageXSecState(state.activeGeometryId);
    };

    /**
     * @param {XSecState} xsecState
     */
    const applySkinningInputs = (xsecState) => {
      const section = geometry.getActiveXSec(xsecState);
      const countEl = document.getElementById('skin-count');
      if(countEl) {
        countEl.textContent = xsecState.sections.length.toString();
      }
      const indexRange = document.getElementById('skin-index-range');
      const indexInput = document.getElementById('skin-index');
      if(indexRange) {
        indexRange.max = xsecState.sections.length.toString();
        indexRange.value = (xsecState.activeIndex + 1).toString();
      }
      if(indexInput) {
        indexInput.max = xsecState.sections.length.toString();
        indexInput.value = (xsecState.activeIndex + 1).toString();
      }

      const skin = section.skinning;
      const allSym = document.getElementById('skin-all-sym');
      const tbSym = document.getElementById('skin-tb-sym');
      const rlSym = document.getElementById('skin-rl-sym');
      if(allSym) {
        allSym.checked = skin.allSym;
      }
      if(tbSym) {
        tbSym.checked = skin.tbSym;
        tbSym.disabled = skin.allSym;
      }
      if(rlSym) {
        rlSym.checked = skin.rlSym;
        rlSym.disabled = skin.allSym;
      }

      sides.forEach((side) => {
        const sideParams = getSide(skin, side.key);
        const contSelect = document.getElementById(`skin-${side.key}-cont`);
        if(contSelect) {
          contSelect.value = sideParams.continuity.toString();
        }
        props.forEach((prop) => {
          const leftSet = document.getElementById(`skin-${side.key}-${prop.key}-l-set`);
          const leftInput = document.getElementById(`skin-${side.key}-${prop.key}-l`);
          const eqInput = document.getElementById(`skin-${side.key}-${prop.key}-eq`);
          const rightSet = document.getElementById(`skin-${side.key}-${prop.key}-r-set`);
          const rightInput = document.getElementById(`skin-${side.key}-${prop.key}-r`);
          const setKey = getSetKey(prop.key);
          if(leftSet) {
            leftSet.checked = !!sideParams.left[setKey];
          }
          if(leftInput) {
            leftInput.value = String(sideParams.left[prop.key]);
          }
          if(eqInput) {
            eqInput.checked = !!sideParams.equal[prop.key];
          }
          if(rightSet) {
            rightSet.checked = !!sideParams.right[setKey];
          }
          if(rightInput) {
            rightInput.value = String(sideParams.right[prop.key]);
          }
        });
      });

      updateSkinningControlState(skin, xsecState.activeIndex, xsecState.sections.length);
      updateSectionHighlights(isSkinningTabActive());
    };

    /**
     * @param {SkinningParams} skin
     * @param {number} activeIndex
     * @param {number} xsecCount
     */
    const updateSkinningControlState = (skin, activeIndex, xsecCount) => {
      sides.forEach((side) => {
        const sideParams = getSide(skin, side.key);
        const isTop = side.key === 'top';
        const sideDisabled =
          (skin.allSym && side.key !== 'top') ||
          (skin.tbSym && side.key === 'bottom') ||
          (skin.rlSym && side.key === 'left');
        const contSelect = document.getElementById(`skin-${side.key}-cont`);
        if(contSelect) {
          contSelect.disabled = !isTop || activeIndex === 0 || activeIndex === xsecCount - 1;
        }
        props.forEach((prop) => {
          const leftSet = document.getElementById(`skin-${side.key}-${prop.key}-l-set`);
          const leftInput = document.getElementById(`skin-${side.key}-${prop.key}-l`);
          const eqInput = document.getElementById(`skin-${side.key}-${prop.key}-eq`);
          const rightSet = document.getElementById(`skin-${side.key}-${prop.key}-r-set`);
          const rightInput = document.getElementById(`skin-${side.key}-${prop.key}-r`);
          const setKey = getSetKey(prop.key);

          const leftSetValue = !!sideParams.left[setKey];
          const rightSetValue = !!sideParams.right[setKey];
          const eqValue = !!sideParams.equal[prop.key];
          const contLock = prop.key === 'curvature' ? sideParams.continuity >= 2 : sideParams.continuity >= 1;
          const setDisabled =
            sideDisabled ||
            prop.key === 'strength' ||
            prop.key === 'slew' ||
            (!isTop && (prop.key === 'angle' || prop.key === 'curvature'));

          if(leftSet) {
            leftSet.disabled = setDisabled;
          }
          if(leftInput) {
            leftInput.disabled = sideDisabled || !leftSetValue;
          }
          if(eqInput) {
            eqInput.disabled = sideDisabled || contLock || !leftSetValue;
          }
          if(rightSet) {
            rightSet.disabled = setDisabled || eqValue || contLock;
          }
          if(rightInput) {
            rightInput.disabled = sideDisabled || eqValue || !rightSetValue;
          }
        });
      });
    };

    const updateSkinningMesh = () => {
      if(!state.activeGeometryId) {
        return;
      }
      geometry.updateGeometryMesh(state.activeGeometryId);
      const xsecState = getActiveXSecState();
      if(xsecState) {
        applySkinningInputs(xsecState);
      }
    };

    /**
     * @param {SkinningParams} skin
     * @returns {SkinningParams}
     */
    const syncSkinningState = (skin) => normalizeSkinningParams(skin);

    const attachSkinningHandlers = () => {
      const skinningPanel = document.querySelector('.tab-panel[data-panel="skinning"]');
      if(skinningPanel) {
        const syncHighlight = () => {
          const enabled = skinningPanel.classList.contains('active') && document.body.dataset.editorOpen !== 'false';
          updateSectionHighlights(enabled);
        };
        const observer = new MutationObserver(syncHighlight);
        observer.observe(skinningPanel, { attributes: true, attributeFilter: ['class'] });
        syncHighlight();
      }

      /**
       * @param {number} value
       */
      const clampIndexValue = (value) => clampIndexForState(getActiveXSecState(), value);

      /**
       * @param {number} value
       */
      const applyIndex = (value) => {
        const xsecState = getActiveXSecState();
        if(!xsecState) {
          return;
        }
        const nextIndex = Math.min(Math.max(Math.round(value) - 1, 0), xsecState.sections.length - 1);
        xsecState.activeIndex = nextIndex;
        xsecSync?.applyXSecInputs(xsecState);
        applySkinningInputs(xsecState);
      };
      bindRangePair('skin-index-range', 'skin-index', applyIndex, {
        isInt: true,
        clamp: clampIndexValue
      });

      const allSym = document.getElementById('skin-all-sym');
      const tbSym = document.getElementById('skin-tb-sym');
      const rlSym = document.getElementById('skin-rl-sym');
      const applySym = () => {
        const xsecState = getActiveXSecState();
        if(!xsecState) {
          return;
        }
        const section = geometry.getActiveXSec(xsecState);
        if(allSym) {
          section.skinning.allSym = allSym.checked;
        }
        if(tbSym) {
          section.skinning.tbSym = tbSym.checked;
        }
        if(rlSym) {
          section.skinning.rlSym = rlSym.checked;
        }
        section.skinning = syncSkinningState(section.skinning);
        applySkinningInputs(xsecState);
        updateSkinningMesh();
      };
      allSym?.addEventListener('change', applySym);
      tbSym?.addEventListener('change', applySym);
      rlSym?.addEventListener('change', applySym);

      sides.forEach((side) => {
        const contSelect = document.getElementById(`skin-${side.key}-cont`);
        contSelect?.addEventListener('change', () => {
          const xsecState = getActiveXSecState();
          if(!xsecState || !contSelect) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          sideParams.continuity = Number.parseInt(contSelect.value, 10) || 0;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });

        props.forEach((prop) => {
          const leftSet = document.getElementById(`skin-${side.key}-${prop.key}-l-set`);
          const leftInput = document.getElementById(`skin-${side.key}-${prop.key}-l`);
          const eqInput = document.getElementById(`skin-${side.key}-${prop.key}-eq`);
          const rightSet = document.getElementById(`skin-${side.key}-${prop.key}-r-set`);
          const rightInput = document.getElementById(`skin-${side.key}-${prop.key}-r`);

          leftSet?.addEventListener('change', () => {
            const xsecState = getActiveXSecState();
            if(!xsecState || !leftSet) {
              return;
            }
            const section = geometry.getActiveXSec(xsecState);
            const sideParams = getSide(section.skinning, side.key);
            const setKey = getSetKey(prop.key);
            sideParams.left[setKey] = leftSet.checked;
            section.skinning = syncSkinningState(section.skinning);
            applySkinningInputs(xsecState);
            updateSkinningMesh();
          });

          rightSet?.addEventListener('change', () => {
            const xsecState = getActiveXSecState();
            if(!xsecState || !rightSet) {
              return;
            }
            const section = geometry.getActiveXSec(xsecState);
            const sideParams = getSide(section.skinning, side.key);
            const setKey = getSetKey(prop.key);
            sideParams.right[setKey] = rightSet.checked;
            section.skinning = syncSkinningState(section.skinning);
            applySkinningInputs(xsecState);
            updateSkinningMesh();
          });

          eqInput?.addEventListener('change', () => {
            const xsecState = getActiveXSecState();
            if(!xsecState || !eqInput) {
              return;
            }
            const section = geometry.getActiveXSec(xsecState);
            const sideParams = getSide(section.skinning, side.key);
            sideParams.equal[prop.key] = eqInput.checked;
            section.skinning = syncSkinningState(section.skinning);
            applySkinningInputs(xsecState);
            updateSkinningMesh();
          });

          bindNumberInputCommit(leftInput, (value) => {
            const xsecState = getActiveXSecState();
            if(!xsecState) {
              return;
            }
            const section = geometry.getActiveXSec(xsecState);
            const sideParams = getSide(section.skinning, side.key);
            sideParams.left[prop.key] = value;
            section.skinning = syncSkinningState(section.skinning);
            applySkinningInputs(xsecState);
            updateSkinningMesh();
          });

          bindNumberInputCommit(rightInput, (value) => {
            const xsecState = getActiveXSecState();
            if(!xsecState) {
              return;
            }
            const section = geometry.getActiveXSec(xsecState);
            const sideParams = getSide(section.skinning, side.key);
            sideParams.right[prop.key] = value;
            section.skinning = syncSkinningState(section.skinning);
            applySkinningInputs(xsecState);
            updateSkinningMesh();
          });
        });
      });

      document.addEventListener('editor-tab-change', (event) => {
        const tab = (event).detail;
        updateSectionHighlights(tab === 'skinning');
      });

      document.addEventListener('editor-open-change', (event) => {
        const open = (event).detail;
        if(!open) {
          updateSectionHighlights(false);
          return;
        }
        updateSectionHighlights(isSkinningTabActive());
      });
    };

    /**
     * @param {XSecSync} sync
     */
    const setXSecSync = (sync) => {
      xsecSync = sync;
    };

    return { applySkinningInputs, attachSkinningHandlers, setXSecSync };
  }
}

const { getSetKey, getSkinPanel, buildSkinningPanel, getSide } = WEBVSP_EDIT_PANEL_SKINNING;

export const { createEditPanelSkinning } = WEBVSP_EDIT_PANEL_SKINNING;

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} XSecSync
 * @property {(state: XSecState) => void} applyXSecInputs
 */
