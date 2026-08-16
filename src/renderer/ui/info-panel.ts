/**
 * @file WebVSP info panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { infoData } from './info-data.js';
import { t } from '../i18n.js';

type AppInfo = {
  name: string;
  version: string;
};

export const initInfoPanel = () => {
  const nameEl = document.getElementById('info-app-name');
  const versionEl = document.getElementById('info-app-version');
  const panelEl = document.getElementById('info-panel');
  const textEl = panelEl?.querySelector('.info-text') as HTMLParagraphElement | null;
  const listEl = panelEl?.querySelector('.info-list') as HTMLUListElement | null;
  if(!nameEl && !versionEl) {
    return;
  }

  let lastInfo: Partial<AppInfo> | null = null;

  const applyInfo = (info?: Partial<AppInfo> | null) => {
    lastInfo = info ?? null;
    const name = info?.name?.trim();
    if(name && nameEl) {
      nameEl.textContent = name;
    }
    const version = info?.version?.trim();
    if(version && versionEl) {
      versionEl.textContent = `${t('info.versionPrefix')} ${version}`;
    }
  };

  const wireExternalLinks = () => {
    if(!panelEl) {
      return;
    }
    const openExternal = window.webvsp?.openExternal;
    panelEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest('a[href]') as HTMLAnchorElement | null;
      if(!link) {
        return;
      }
      const url = link.getAttribute('href');
      if(!url) {
        return;
      }
      if(openExternal) {
        event.preventDefault();
        void openExternal(url);
      } // otherwise fall back to the link's default behavior
    });
  };

  const renderInfoText = () => {
    if(!textEl) {
      return;
    }
    textEl.innerHTML = '';
    const inspired = document.createElement('span');
    inspired.textContent = `${t('info.inspiredBy')} `;
    const inspiredLink = document.createElement('a');
    inspiredLink.href = infoData.app.inspiredBy.url;
    inspiredLink.target = '_blank';
    inspiredLink.rel = 'noreferrer';
    inspiredLink.textContent = infoData.app.inspiredBy.name;
    const separator = document.createElement('span');
    separator.textContent = `. ${t('info.builtWith')} `;
    textEl.appendChild(inspired);
    textEl.appendChild(inspiredLink);
    textEl.appendChild(separator);
    infoData.stack.forEach((item, index) => {
      const link = document.createElement('a');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = item.name;
      textEl.appendChild(link);
      const isLast = index === infoData.stack.length - 1;
      const joiner = document.createElement('span');
      if(isLast) {
        joiner.textContent = '.';
      } else if(index === infoData.stack.length - 2) {
        joiner.textContent = `, ${t('info.listAnd')} `;
      } else {
        joiner.textContent = ', ';
      }
      textEl.appendChild(joiner);
    });
    const repoSentence = document.createElement('span');
    repoSentence.innerHTML = ` <br> ${t('info.sourceCode')} `;
    const repoLink = document.createElement('a');
    repoLink.href = infoData.repository.url;
    repoLink.target = '_blank';
    repoLink.rel = 'noreferrer';
    repoLink.textContent = infoData.repository.name;
    const repoEnd = document.createElement('span');
    repoEnd.textContent = ` ${t('info.repository')}`;
    textEl.appendChild(repoSentence);
    textEl.appendChild(repoLink);
    textEl.appendChild(repoEnd);
  };

  const renderUsedProjects = () => {
    if(!listEl) {
      return;
    }
    listEl.innerHTML = '';
    infoData.usedProjects.forEach((project) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = project.url;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = project.name;
      item.appendChild(link);
      listEl.appendChild(item);
    });
  };

  renderInfoText();
  renderUsedProjects();
  wireExternalLinks();
  window.addEventListener('webvsp:language-change', () => {
    renderInfoText();
    renderUsedProjects();
    if(lastInfo) {
      applyInfo(lastInfo);
    }
  });

  const getAppInfo = window.webvsp?.getAppInfo;
  if(!getAppInfo) {
    applyInfo(infoData.app);
    return;
  }
  getAppInfo()
    .then((info) => applyInfo(info))
    .catch(() => applyInfo(infoData.app));
};
