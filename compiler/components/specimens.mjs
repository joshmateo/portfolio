import { REG_MARKS_HTML } from './shell.mjs';
import { escapeHtml } from '../utils.mjs';

function createSpecimenComponents() {
  return {
    'cs-token'(attrs) {
      return `<button type="button" class="cs-tok-chip" data-cs-copy="var(${escapeHtml(attrs.token || '')})"><span class="cs-tok-well ${escapeHtml(attrs.well || '')}"></span><span><strong>${escapeHtml(attrs.label || '')}</strong><small>${escapeHtml(attrs.token || '')}</small></span></button>`;
    },

    'cs-gate'(attrs) {
      return `<button type="button" class="cs-gate-switch" data-cs-gate="${escapeHtml(attrs.num || '')}" aria-pressed="false">
                    <span class="cs-mono">${escapeHtml(attrs.label || '')}</span>
                    <span class="cs-gate-pill"><span class="cs-gate-led" aria-hidden="true"></span><em class="cs-gate-state">PASS</em></span>
                  </button>`;
    },

    'square-editor'(attrs) {
      const figNum = attrs.fig || 'FIG. 03';
      const capDesc = attrs.alt || 'Interactive exploration of four early WYSIWYG and in-page editor concepts';
      return `<figure class="editorial-plate sq-ed-plate" data-sq-editor>
          ${REG_MARKS_HTML}
          <div class="sq-ed-tabs" role="tablist" data-opal="toggle-group" data-mode="tab" aria-label="Editor UI concepts">
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="true" aria-controls="sq-ed-panel-1" id="sq-ed-tab-1" data-ed-tab="1" data-value="1" data-state="on"><span>01</span>Rail Popover</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-2" id="sq-ed-tab-2" data-ed-tab="2" data-value="2"><span>02</span>Side Drawer</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-3" id="sq-ed-tab-3" data-ed-tab="3" data-value="3"><span>03</span>Top Carousel</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-4" id="sq-ed-tab-4" data-ed-tab="4" data-value="4"><span>04</span>Drag &amp; Outline</button>
          </div>

          <div class="sq-ed-stage">
            <!-- Concept 01: Left Rail + Contextual Popover -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-1" role="tabpanel" aria-labelledby="sq-ed-tab-1" data-ed-panel="1">
              <div class="sq-ed-frame sq-ed-frame--rail">
                <div class="sq-ed-rail">
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-ico" aria-hidden="true">‹</span>
                    <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle popover menu" title="Toggle popover">+</button>
                  </div>
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-pill-mini" aria-hidden="true"><span></span></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas">
                  <div class="sq-ed-popover" aria-hidden="true">
                    <span class="sq-ed-pop-title"></span>
                    <span class="sq-ed-pop-line"></span>
                    <span class="sq-ed-pop-line"></span>
                    <span class="sq-ed-pop-line sq-ed-pop-line--short"></span>
                  </div>
                  <div class="sq-ed-hero-wire">
                    <span class="sq-ed-wire-h"></span>
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>01 / Left Rail + Popover:</strong> Keeps nearly the entire live storefront unobstructed while adding blocks from a compact contextual menu. <em>Click + on the rail to toggle.</em></p>
            </div>

            <!-- Concept 02: Left Rail + Slide-Out Section Drawer -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-2" role="tabpanel" aria-labelledby="sq-ed-tab-2" data-ed-panel="2" hidden>
              <div class="sq-ed-frame sq-ed-frame--rail">
                <div class="sq-ed-rail">
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-ico" aria-hidden="true">‹</span>
                    <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle section drawer" title="Toggle drawer">×</button>
                  </div>
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-pill-mini" aria-hidden="true"><span></span></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas">
                  <div class="sq-ed-drawer">
                    <div class="sq-ed-drawer-head">
                      <span class="sq-ed-drawer-title"></span>
                      <span class="sq-ed-drawer-x" aria-hidden="true">×</span>
                    </div>
                    <div class="sq-ed-drawer-list">
                      <button type="button" class="sq-ed-card is-selected" data-ed-card><span>Hero</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Items</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Events</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Donations</span></button>
                    </div>
                  </div>
                  <div class="sq-ed-hero-wire sq-ed-hero-wire--shifted">
                    <span class="sq-ed-wire-h"></span>
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>02 / Left Rail + Section Drawer:</strong> Surfaces visual thumbnails of each module in a vertical library, at the cost of overlapping the left side of the canvas. <em>Click × to toggle drawer.</em></p>
            </div>

            <!-- Concept 03: Top Toolbar + Horizontal Carousel Tray -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-3" role="tabpanel" aria-labelledby="sq-ed-tab-3" data-ed-panel="3" hidden>
              <div class="sq-ed-frame sq-ed-frame--top">
                <div class="sq-ed-topbar">
                  <span class="sq-ed-switch" aria-hidden="true"><span></span></span>
                  <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle section carousel" title="Toggle tray">×</button>
                  <div class="sq-ed-topbar-actions">
                    <span class="sq-ed-btn-ghost" aria-hidden="true"></span>
                    <span class="sq-ed-btn-primary" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas sq-ed-canvas--col">
                  <div class="sq-ed-tray">
                    <div class="sq-ed-tray-head">
                      <span class="sq-ed-drawer-title"></span>
                      <span class="sq-ed-drawer-x" aria-hidden="true">×</span>
                    </div>
                    <div class="sq-ed-tray-row">
                      <button type="button" class="sq-ed-ico" data-ed-carousel="prev" aria-label="Previous module">‹</button>
                      <div class="sq-ed-tray-cards">
                        <button type="button" class="sq-ed-tray-card is-selected" data-ed-card><span>Items Grid</span></button>
                        <button type="button" class="sq-ed-tray-card" data-ed-card><span>Event Pass</span></button>
                        <button type="button" class="sq-ed-tray-card" data-ed-card><span>Donation</span></button>
                      </div>
                      <button type="button" class="sq-ed-ico" data-ed-carousel="next" aria-label="Next module">›</button>
                    </div>
                    <div class="sq-ed-tray-bar"><span class="sq-ed-tray-progress"></span></div>
                  </div>
                  <div class="sq-ed-hero-wire sq-ed-hero-wire--compact">
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>03 / Top Toolbar + Horizontal Carousel:</strong> Preserves full-width storefront proportions while browsing modules horizontally. <em>Click × or arrows to interact.</em></p>
            </div>

            <!-- Concept 04: Page Outline + Drag-and-Drop WYSIWYG Canvas -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-4" role="tabpanel" aria-labelledby="sq-ed-tab-4" data-ed-panel="4" hidden>
              <div class="sq-ed-frame sq-ed-frame--top">
                <div class="sq-ed-topbar">
                  <span class="sq-ed-switch" aria-hidden="true"><span></span></span>
                  <span class="sq-ed-ico sq-ed-ico--accent" aria-hidden="true">+</span>
                  <div class="sq-ed-topbar-actions">
                    <span class="sq-ed-btn-ghost" aria-hidden="true"></span>
                    <span class="sq-ed-btn-primary" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-split">
                  <div class="sq-ed-outline">
                    <div class="sq-ed-outline-head"><span></span></div>
                    <button type="button" class="sq-ed-thumb" data-ed-thumb="0" aria-label="Header block">
                      <span class="sq-ed-thumb-line"></span>
                      <span class="sq-ed-thumb-line sq-ed-thumb-line--sm"></span>
                    </button>
                    <button type="button" class="sq-ed-thumb is-selected" data-ed-thumb="1" aria-label="Split grid block">
                      <span class="sq-ed-thumb-rings"></span>
                    </button>
                    <button type="button" class="sq-ed-thumb sq-ed-thumb--empty" data-ed-thumb="2" aria-label="Empty section slot">×</button>
                    <div class="sq-ed-drag-ghost" aria-hidden="true">
                      <span class="sq-ed-dg-a"></span>
                      <span class="sq-ed-dg-b"></span>
                      <span class="sq-ed-dg-c"></span>
                    </div>
                  </div>
                  <div class="sq-ed-wy-canvas">
                    <div class="sq-ed-wy-grid">
                      <div class="sq-ed-wy-col-a">
                        <span class="sq-ed-wy-top"></span>
                        <span class="sq-ed-wy-dark"></span>
                      </div>
                      <div class="sq-ed-wy-col-b">
                        <span class="sq-ed-wy-mid"></span>
                        <span class="sq-ed-wy-add">+ Add Block</span>
                      </div>
                      <div class="sq-ed-wy-col-c">
                        <span class="sq-ed-wy-dark"></span>
                        <span class="sq-ed-wy-light"></span>
                        <span class="sq-ed-wy-top"></span>
                      </div>
                    </div>
                    <div class="sq-ed-wy-dots" aria-hidden="true"><span></span><span></span><span></span></div>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>04 / Page Outline + Drag-and-Drop WYSIWYG:</strong> Powerful for freeform grids, but brittle to maintain across distinct item, event, and donation data models. <em>Click outline thumbnails to inspect.</em></p>
            </div>
          </div>

          <figcaption class="editorial-plate-cap"><span class="editorial-plate-fig">${escapeHtml(figNum)}</span><span class="editorial-plate-desc">${escapeHtml(capDesc)}</span></figcaption>
        </figure>`;
    },

    'square-flow'(attrs) {
      const figNum = attrs.fig || 'FIG. 05C';
      const capDesc = attrs.alt || 'End-to-end merchant onboarding, selling-type branching, and Square Dashboard management flow';
      const uiChrome = `<rect class="swf-frame" x="1" y="1" width="158" height="94"/><line class="swf-line" x1="1" y1="12" x2="159" y2="12"/><circle class="swf-dot" cx="8" cy="6.5" r="1.5"/><circle class="swf-dot" cx="14" cy="6.5" r="1.5"/><circle class="swf-dot" cx="20" cy="6.5" r="1.5"/>`;
      const arrowSvg = `<svg class="sq-flow-arrow" viewBox="0 0 24 12" fill="none" aria-hidden="true"><line x1="0" y1="6" x2="21" y2="6"/><polyline points="16,2 21,6 16,10"/></svg>`;
      return `<section class="editorial-band--media mobile-asset-hide">
      <div class="frame">
        <figure class="editorial-plate sq-flow-plate">
          ${REG_MARKS_HTML}
          <div class="sq-flow-head">
            <div class="sq-flow-head-left">
              <span class="sq-flow-kicker">Information Architecture</span>
              <h3 class="sq-flow-title">Onboarding &amp; Storefront Flow</h3>
            </div>
            <div class="sq-flow-legend" aria-label="Diagram legend">
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--main"></span>Core Path</span>
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--branch"></span>Optional Step</span>
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--type"></span>Offering Schema</span>
            </div>
          </div>

          <div class="sq-flow-scroll">
            <div class="sq-flow-canvas">
              <div class="sq-flow-phase">
                <p class="sq-flow-phase-label"><span>Phase 01</span> Onboarding to First Publish</p>
                <div class="sq-flow-track sq-flow-track--p1">
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">01</span><span class="sq-flow-node-name">Template Selection</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-block-strong" x="54" y="21" width="52" height="6"/>
                        <rect class="swf-block" x="42" y="31" width="76" height="3"/>
                        <rect class="swf-block" x="14" y="42" width="40" height="42"/>
                        <rect class="swf-block" x="60" y="42" width="40" height="42"/>
                        <rect class="swf-block" x="106" y="42" width="40" height="42"/>
                      </svg>
                      <p class="sq-flow-meta">Welcome message · Choose template</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">02</span><span class="sq-flow-node-name">Template Preview</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="2" y="13" width="156" height="9"/>
                        <rect class="swf-cta" x="132" y="15.5" width="22" height="4"/>
                        <rect class="swf-block-strong" x="14" y="30" width="132" height="34"/>
                        <rect class="swf-block" x="14" y="70" width="62" height="16"/>
                        <rect class="swf-block" x="84" y="70" width="62" height="16"/>
                      </svg>
                      <p class="sq-flow-meta">Full scrollable storefront preview</p>
                    </div>
                    <div class="sq-flow-branch-link" aria-hidden="true"></div>
                    <div class="sq-flow-node sq-flow-node--branch">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">02B</span><span class="sq-flow-node-name">General Disclaimer</span></div>
                      <p class="sq-flow-meta">Confirm &amp; supply basic business info before editing</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">03</span><span class="sq-flow-node-name">Business Info</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-cta" x="130" y="16" width="22" height="4.5"/>
                        <rect class="swf-field" x="56" y="25" width="48" height="7"/>
                        <rect class="swf-field" x="34" y="38" width="28" height="28"/>
                        <rect class="swf-field" x="68" y="38" width="58" height="10"/>
                        <rect class="swf-field" x="68" y="52" width="58" height="14"/>
                        <rect class="swf-field" x="34" y="72" width="92" height="10"/>
                      </svg>
                      <p class="sq-flow-meta">Logo, Name, Description · Map &amp; Street Address</p>
                    </div>
                    <div class="sq-flow-branch-link" aria-hidden="true"></div>
                    <div class="sq-flow-node sq-flow-node--branch">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">03B</span><span class="sq-flow-node-name">Business Hours</span></div>
                      <p class="sq-flow-meta">Optional weekly schedule for local pickup</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node sq-flow-node--accent">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">04</span><span class="sq-flow-node-name">Select Selling Type</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-cta" x="130" y="16" width="22" height="4.5"/>
                        <rect class="swf-field" x="56" y="26" width="48" height="7"/>
                        <rect class="swf-field" x="42" y="38" width="76" height="4"/>
                        <rect class="swf-field" x="24" y="50" width="34" height="28"/>
                        <rect class="swf-field-accent" x="63" y="50" width="34" height="28"/>
                        <rect class="swf-field" x="102" y="50" width="34" height="28"/>
                      </svg>
                      <p class="sq-flow-meta">Branches into dedicated offering schemas</p>
                    </div>
                    <div class="sq-flow-fan">
                      <div class="sq-flow-sub"><strong>Ticket</strong><span>Event Name · Date Range · Tiers · Location</span></div>
                      <div class="sq-flow-sub"><strong>Item</strong><span>Import Items · Create New · Filter / Search</span></div>
                      <div class="sq-flow-sub"><strong>Donation</strong><span>Campaign · Price Tiers · Social Sharing</span></div>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">05</span><span class="sq-flow-node-name">Site Editor</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="2" y="13" width="156" height="9"/>
                        <rect class="swf-cta" x="130" y="15.5" width="24" height="4"/>
                        <rect class="swf-block-strong" x="14" y="29" width="132" height="42"/>
                        <rect class="swf-block" x="48" y="75" width="64" height="5"/>
                        <rect class="swf-bar" x="2" y="85" width="156" height="9"/>
                      </svg>
                      <p class="sq-flow-meta">Add Widgets · Page Controls · Save &amp; Publish</p>
                    </div>
                  </div>
                </div>
              </div>

              <div class="sq-flow-handoff" aria-hidden="true">
                <span class="sq-flow-handoff-line"></span>
                <span class="sq-flow-handoff-tag">Published Storefront ↳ Continues in Square Dashboard</span>
                <span class="sq-flow-handoff-line"></span>
              </div>

              <div class="sq-flow-phase">
                <p class="sq-flow-phase-label"><span>Phase 02</span> Dashboard &amp; Ongoing Management</p>
                <div class="sq-flow-track sq-flow-track--p2">
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">06</span><span class="sq-flow-node-name">Order Management</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="1" y="12" width="12" height="83"/>
                        <rect class="swf-block" x="20" y="20" width="22" height="4"/>
                        <rect class="swf-block-strong" x="20" y="34" width="62" height="40"/>
                        <rect class="swf-cta" x="34" y="79" width="30" height="4.5"/>
                        <rect class="swf-block" x="90" y="34" width="58" height="22"/>
                        <rect class="swf-block" x="90" y="60" width="58" height="16"/>
                      </svg>
                      <p class="sq-flow-meta">Incoming Orders · Filter / Search · New &amp; Complete · Campaigns</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">07</span><span class="sq-flow-node-name">Online Products</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="1" y="12" width="12" height="83"/>
                        <rect class="swf-cta" x="122" y="20" width="26" height="5"/>
                        <rect class="swf-block-strong" x="20" y="32" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="42" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="52" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="62" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="72" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="82" width="128" height="6"/>
                      </svg>
                      <p class="sq-flow-meta">All Items · Filter / Search · Create New</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node sq-flow-node--accent">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">08</span><span class="sq-flow-node-name">Selling Type Popup</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-field" x="56" y="28" width="48" height="7"/>
                        <rect class="swf-field" x="24" y="46" width="34" height="28"/>
                        <rect class="swf-field-accent" x="63" y="46" width="34" height="28"/>
                        <rect class="swf-field" x="102" y="46" width="34" height="28"/>
                      </svg>
                      <p class="sq-flow-meta">Tickets · Items · Donations launcher</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-fan sq-flow-fan--standalone">
                      <div class="sq-flow-sub"><strong>Event Modal</strong><span>Event Name · Description · Date Range · Tiers · Location</span></div>
                      <div class="sq-flow-sub"><strong>Generic Item Modal</strong><span>Import Items · Create New Item · Filter / Search</span></div>
                      <div class="sq-flow-sub"><strong>Donation Modal</strong><span>Campaign Name · Description · Price Tiers · Social Sharing</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <figcaption class="editorial-plate-cap"><span class="editorial-plate-fig">${escapeHtml(figNum)}</span><span class="editorial-plate-desc">${escapeHtml(capDesc)}</span></figcaption>
        </figure>
      </div>
    </section>`;
    },

    'article-diagram'(attrs) {
      const diagrams = {
        'paradox-contribute': `<div class="article-diagram" data-diagram="paradox-contribute">
          <svg class="article-diagram-svg" viewBox="0 0 960 440" fill="none" role="img" aria-label="${escapeHtml(attrs.label || attrs.caption || 'Diagram comparing teams building inconsistent components in silos versus contributing once to a shared core that benefits all teams')}">
            <!-- Subtle architectural center divider -->
            <line class="diag-divider" x1="372" y1="32" x2="372" y2="408" stroke-dasharray="3 5"/>

            <!-- LEFT PANEL: SILOED (3 isolated teams building 3 visibly inconsistent versions) -->
            <g class="diag-panel diag-panel--siloed">
              <rect x="0" y="0" width="372" height="440" fill="transparent"/>
              <text class="diag-label" x="44" y="50">SILOED</text>
              <text class="diag-sublabel" x="44" y="68">3× EFFORT · INCONSISTENT</text>

              <!-- Silo 1: Slate (sharp, cramped box) -->
              <g class="diag-row diag-row--slate">
                <rect class="diag-silo-box" x="44" y="92" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-slate" cx="92" cy="133" r="24"/>
                <circle class="diag-node-fill diag-fill-slate" cx="92" cy="133" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="128" r="4.8"/>
                <path class="diag-avatar-body" d="M83 141c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--slate" x1="122" y1="133" x2="214" y2="133"/>
                <polyline class="diag-arrow diag-stroke-slate" points="210,128 218,133 210,138"/>
                <!-- Divergent Variant A: sharp rectangle, dense lines -->
                <rect class="diag-comp diag-comp--slate" x="230" y="109" width="84" height="48" rx="0"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="121" x2="304" y2="121"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="133" x2="288" y2="133"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="145" x2="296" y2="145"/>
              </g>

              <!-- Silo 2: Plum (over-rounded, tall/narrow box) -->
              <g class="diag-row diag-row--plum">
                <rect class="diag-silo-box" x="44" y="192" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-plum" cx="92" cy="233" r="24"/>
                <circle class="diag-node-fill diag-fill-plum" cx="92" cy="233" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="228" r="4.8"/>
                <path class="diag-avatar-body" d="M83 241c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--plum" x1="122" y1="233" x2="222" y2="233"/>
                <polyline class="diag-arrow diag-stroke-plum" points="218,228 226,233 218,238"/>
                <!-- Divergent Variant B: pill-rounded, centered icon + single line -->
                <rect class="diag-comp diag-comp--plum" x="238" y="205" width="68" height="56" rx="16"/>
                <circle class="diag-stroke-plum" cx="272" cy="225" r="6" stroke-width="1.4"/>
                <line class="diag-comp-tick diag-stroke-plum" x1="254" y1="244" x2="290" y2="244"/>
              </g>

              <!-- Silo 3: Rose (asymmetric split card) -->
              <g class="diag-row diag-row--rose">
                <rect class="diag-silo-box" x="44" y="292" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-rose" cx="92" cy="333" r="24"/>
                <circle class="diag-node-fill diag-fill-rose" cx="92" cy="333" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="328" r="4.8"/>
                <path class="diag-avatar-body" d="M83 341c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--rose" x1="122" y1="333" x2="208" y2="333"/>
                <polyline class="diag-arrow diag-stroke-rose" points="204,328 212,333 204,338"/>
                <!-- Divergent Variant C: wide flat bar with two side-by-side blocks -->
                <rect class="diag-comp diag-comp--rose" x="224" y="315" width="94" height="36" rx="6"/>
                <rect class="diag-stroke-rose" x="234" y="324" width="22" height="18" rx="2" stroke-width="1.2"/>
                <line class="diag-comp-tick diag-stroke-rose" x1="266" y1="329" x2="306" y2="329"/>
                <line class="diag-comp-tick diag-stroke-rose" x1="266" y1="338" x2="294" y2="338"/>
              </g>
            </g>

            <!-- RIGHT PANEL: CONTRIBUTE TO CORE (1 contributor -> 1 canonical component in Core -> all 3 teams benefit) -->
            <g class="diag-panel diag-panel--shared">
              <rect x="372" y="0" width="588" height="440" fill="transparent"/>
              <text class="diag-label" x="412" y="50">CONTRIBUTE TO CORE</text>
              <text class="diag-sublabel" x="412" y="68">BUILT ONCE · SHARED BY ALL</text>

              <!-- Contributor -> Shared Core path -->
              <line class="diag-flow diag-flow--plum" x1="472" y1="233" x2="542" y2="233"/>
              <polyline class="diag-arrow diag-stroke-plum" points="538,228 546,233 538,238"/>

              <!-- Shared Core -> 3 Adopting Teams (branched distribution) -->
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 724 233 L 724 133 L 782 133"/>
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 782 233"/>
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 724 233 L 724 333 L 782 333"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,128 786,133 778,138"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,228 786,233 778,238"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,328 786,333 778,338"/>

              <!-- Contributor Node -->
              <g class="diag-contributor">
                <circle class="diag-node-ring diag-stroke-plum" cx="442" cy="233" r="24"/>
                <circle class="diag-node-fill diag-fill-plum" cx="442" cy="233" r="19"/>
                <circle class="diag-avatar-head" cx="442" cy="228" r="4.8"/>
                <path class="diag-avatar-body" d="M433 241c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <text class="diag-micro" x="442" y="276" text-anchor="middle">CONTRIBUTOR</text>
              </g>

              <!-- Central Shared Core (1 canonical component living inside the core system frame) -->
              <g class="diag-hub">
                <rect class="diag-core-frame diag-stroke-spotify" x="556" y="175" width="120" height="116" rx="8" stroke-dasharray="3 4"/>
                <!-- Canonical Component inside Core -->
                <rect class="diag-comp diag-comp--spotify" x="578" y="207" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="223" x2="642" y2="223"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="235" x2="634" y2="235"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="247" x2="622" y2="247"/>
                <text class="diag-micro diag-micro--core" x="616" y="310" text-anchor="middle">SHARED CORE</text>
              </g>

              <!-- Adopting Team 1 (Slate receives exact canonical component) -->
              <g class="diag-dist diag-dist--1">
                <rect class="diag-comp diag-comp--spotify" x="798" y="107" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="123" x2="862" y2="123"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="135" x2="854" y2="135"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="147" x2="842" y2="147"/>
                <circle class="diag-badge-bg" cx="876" cy="158" r="15"/>
                <circle class="diag-fill-slate" cx="876" cy="158" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="155" r="3"/>
                <path class="diag-avatar-body" d="M871 163.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
              </g>

              <!-- Adopting Team 2 (Plum receives exact canonical component) -->
              <g class="diag-dist diag-dist--2">
                <rect class="diag-comp diag-comp--spotify" x="798" y="207" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="223" x2="862" y2="223"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="235" x2="854" y2="235"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="247" x2="842" y2="247"/>
                <circle class="diag-badge-bg" cx="876" cy="258" r="15"/>
                <circle class="diag-fill-plum" cx="876" cy="258" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="255" r="3"/>
                <path class="diag-avatar-body" d="M871 263.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
              </g>

              <!-- Adopting Team 3 (Rose receives exact canonical component) -->
              <g class="diag-dist diag-dist--3">
                <rect class="diag-comp diag-comp--spotify" x="798" y="307" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="323" x2="862" y2="323"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="335" x2="854" y2="335"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="347" x2="842" y2="347"/>
                <circle class="diag-badge-bg" cx="876" cy="358" r="15"/>
                <circle class="diag-fill-rose" cx="876" cy="358" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="355" r="3"/>
                <path class="diag-avatar-body" d="M871 363.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
                <text class="diag-micro" x="836" y="392" text-anchor="middle">EVERYONE BENEFITS</text>
              </g>
            </g>
          </svg>
        </div>`,
        'paradox-federated': `<div class="article-diagram" data-diagram="paradox-federated">
          <svg class="article-diagram-svg" viewBox="0 -28 960 516" fill="none" role="img" aria-label="${escapeHtml(attrs.label || attrs.caption || 'Interactive centralized and federated design system team diagram')}">
            <!-- Subtle concentric architectural orbit guides -->
            <circle class="diag-orbit" cx="480" cy="230" r="118" stroke-dasharray="2 6"/>
            <circle class="diag-orbit" cx="480" cy="230" r="196" stroke-dasharray="2 6"/>

            <!-- LAYER 3: FEATURE TEAMS (4 outer clusters of 3 designers + outward arrows from ambassadors) -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--teams">
              <!-- North Team -->
              <line class="diag-flow diag-flow--ink" x1="480" y1="80" x2="480" y2="56"/>
              <polyline class="diag-arrow diag-stroke-ink" points="476,60 480,53 484,60"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="446" cy="30" r="13"/><circle class="diag-avatar-head" cx="446" cy="27" r="3"/><path class="diag-avatar-body" d="M441 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="480" cy="30" r="13"/><circle class="diag-avatar-head" cx="480" cy="27" r="3"/><path class="diag-avatar-body" d="M475 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="514" cy="30" r="13"/><circle class="diag-avatar-head" cx="514" cy="27" r="3"/><path class="diag-avatar-body" d="M509 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- South Team -->
              <line class="diag-flow diag-flow--ink" x1="480" y1="380" x2="480" y2="404"/>
              <polyline class="diag-arrow diag-stroke-ink" points="476,400 480,407 484,400"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="446" cy="430" r="13"/><circle class="diag-avatar-head" cx="446" cy="427" r="3"/><path class="diag-avatar-body" d="M441 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="480" cy="430" r="13"/><circle class="diag-avatar-head" cx="480" cy="427" r="3"/><path class="diag-avatar-body" d="M475 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="514" cy="430" r="13"/><circle class="diag-avatar-head" cx="514" cy="427" r="3"/><path class="diag-avatar-body" d="M509 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- West Team -->
              <line class="diag-flow diag-flow--ink" x1="330" y1="230" x2="296" y2="230"/>
              <polyline class="diag-arrow diag-stroke-ink" points="300,226 293,230 300,234"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="196" r="13"/><circle class="diag-avatar-head" cx="264" cy="193" r="3"/><path class="diag-avatar-body" d="M259 201.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="230" r="13"/><circle class="diag-avatar-head" cx="264" cy="227" r="3"/><path class="diag-avatar-body" d="M259 235.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="264" r="13"/><circle class="diag-avatar-head" cx="264" cy="261" r="3"/><path class="diag-avatar-body" d="M259 269.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- East Team -->
              <line class="diag-flow diag-flow--ink" x1="630" y1="230" x2="664" y2="230"/>
              <polyline class="diag-arrow diag-stroke-ink" points="660,226 667,230 660,234"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="196" r="13"/><circle class="diag-avatar-head" cx="696" cy="193" r="3"/><path class="diag-avatar-body" d="M691 201.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="230" r="13"/><circle class="diag-avatar-head" cx="696" cy="227" r="3"/><path class="diag-avatar-body" d="M691 235.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="264" r="13"/><circle class="diag-avatar-head" cx="696" cy="261" r="3"/><path class="diag-avatar-body" d="M691 269.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
            </g>

            <!-- LAYER 2: SYSTEM AMBASSADORS (4 half-system / half-team split circles + bidirectional arrows) -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--ambassadors" data-panel="ambassadors">
              <!-- Bidirectional connectors: North -->
              <line class="diag-flow diag-flow--spotify" x1="487" y1="192" x2="487" y2="148"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="483,152 487,146 491,152"/>
              <line class="diag-flow diag-flow--ink" x1="473" y1="148" x2="473" y2="192"/>
              <polyline class="diag-arrow diag-stroke-ink" points="469,188 473,194 477,188"/>

              <!-- Bidirectional connectors: South -->
              <line class="diag-flow diag-flow--spotify" x1="473" y1="268" x2="473" y2="312"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="469,308 473,314 477,308"/>
              <line class="diag-flow diag-flow--ink" x1="487" y1="312" x2="487" y2="268"/>
              <polyline class="diag-arrow diag-stroke-ink" points="483,272 487,266 491,272"/>

              <!-- Bidirectional connectors: West -->
              <line class="diag-flow diag-flow--spotify" x1="442" y1="223" x2="398" y2="223"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="402,219 396,223 402,227"/>
              <line class="diag-flow diag-flow--ink" x1="398" y1="237" x2="442" y2="237"/>
              <polyline class="diag-arrow diag-stroke-ink" points="438,233 444,237 438,241"/>

              <!-- Bidirectional connectors: East -->
              <line class="diag-flow diag-flow--spotify" x1="518" y1="237" x2="562" y2="237"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="558,233 564,237 558,241"/>
              <line class="diag-flow diag-flow--ink" x1="562" y1="223" x2="518" y2="223"/>
              <polyline class="diag-arrow diag-stroke-ink" points="522,219 516,223 522,227"/>

              <!-- North Ambassador (Left Ink / Right Green) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="112" r="30"/>
                <path class="diag-fill-ink" d="M 480 86 A 26 26 0 0 0 480 138 Z"/>
                <path class="diag-fill-spotify" d="M 480 86 A 26 26 0 0 1 480 138 Z"/>
                <circle class="diag-avatar-head" cx="480" cy="106" r="6"/>
                <path class="diag-avatar-body" d="M469 122c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- South Ambassador (Left Green / Right Ink) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="348" r="30"/>
                <path class="diag-fill-spotify" d="M 480 322 A 26 26 0 0 0 480 374 Z"/>
                <path class="diag-fill-ink" d="M 480 322 A 26 26 0 0 1 480 374 Z"/>
                <circle class="diag-avatar-head" cx="480" cy="342" r="6"/>
                <path class="diag-avatar-body" d="M469 358c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- West Ambassador (Top Green / Bottom Ink) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="362" cy="230" r="30"/>
                <path class="diag-fill-spotify" d="M 336 230 A 26 26 0 0 1 388 230 Z"/>
                <path class="diag-fill-ink" d="M 336 230 A 26 26 0 0 0 388 230 Z"/>
                <circle class="diag-avatar-head" cx="362" cy="224" r="6"/>
                <path class="diag-avatar-body" d="M351 240c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- East Ambassador (Top Ink / Bottom Green) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="598" cy="230" r="30"/>
                <path class="diag-fill-ink" d="M 572 230 A 26 26 0 0 1 624 230 Z"/>
                <path class="diag-fill-spotify" d="M 572 230 A 26 26 0 0 0 624 230 Z"/>
                <circle class="diag-avatar-head" cx="598" cy="224" r="6"/>
                <path class="diag-avatar-body" d="M587 240c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>
            </g>

            <!-- LAYER 1: CENTRAL SYSTEM TEAM HUB -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--hub" data-panel="hub">
              <circle class="diag-hub-halo diag-stroke-spotify" cx="480" cy="230" r="42" stroke-dasharray="3 4"/>
              <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="230" r="34"/>
              <circle class="diag-node-fill diag-fill-spotify" cx="480" cy="230" r="28"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="480" cy="223" r="5.4"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M471 238c0-4.6 4-7.5 9-7.5s9 2.9 9 7.5"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="466.5" cy="226" r="3.8"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M460.5 237c0-3 2.5-5 6-5"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="493.5" cy="226" r="3.8"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M499.5 237c0-3-2.5-5-6-5"/>
            </g>

            <!-- Quiet Corner Legend -->
            <g class="diag-legend" aria-hidden="true">
              <circle class="diag-fill-spotify" cx="48" cy="402" r="5"/>
              <text class="diag-legend-text" x="62" y="406">CENTRAL SYSTEM</text>
              <circle class="diag-fill-ink" cx="48" cy="426" r="5"/>
              <text class="diag-legend-text" x="62" y="430">FEATURE TEAMS</text>
            </g>
          </svg>
        </div>`,
      };

      const body = diagrams[attrs.name];
      if (!body) throw new Error(`Unknown <ui-article-diagram name="${attrs.name}">`);

      const capText = attrs.caption || '';
      const descHtml = capText ? `<span class="editorial-plate-desc">${escapeHtml(capText)}</span>` : '';

      return `<div class="article-figure-band">
      <div class="frame">
        <figure class="article-spread-figure grid-12">
          <div class="article-spread-media article-spread-media--diagram">${REG_MARKS_HTML}${body}</div>
          <figcaption class="article-spread-cap">${descHtml}</figcaption>
        </figure>
      </div>
    </div>`;
    },
  };
}

export { createSpecimenComponents };
