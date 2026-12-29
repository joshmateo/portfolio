import { renderTemplate } from './components/parser.mjs';
import { createShellComponents } from './components/shell.mjs';
import { createEditorialComponents } from './components/editorial.mjs';
import { createSpecimenComponents } from './components/specimens.mjs';

function createRegistry(siteData, cssHash, jsHashes, themeColors = { ink: '#0c0d0f', paper: '#eae8e1' }) {
  return {
    ...createShellComponents({ siteData, cssHash, jsHashes, themeColors }),
    ...createEditorialComponents({ siteData }),
    ...createSpecimenComponents(),
  };
}

export { renderTemplate, createRegistry };
