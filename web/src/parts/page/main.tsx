// The developers' page (parts.html): every part in every state, in the four palettes, light and dark. In English only,
// and with nothing of anyone's: the metrics here are made up on the spot, and no database is opened.
//
//   /parts.html                                   the eight looks, one under the other
//   /parts.html?palette=ink-mint&mode=dark        one of them
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Looks } from './Looks';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Looks search={location.search} />
  </StrictMode>,
);
