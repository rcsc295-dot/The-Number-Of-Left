// INTERFACE — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function relationshipRows(world) {
        return world.population
            .filter((data) =>
                NL.isBloodRelative(data)
                    ? data.visits > 0
                    : data.relationship === 'FRIEND' || data.relationship === 'FORMER FRIEND'
            )
            .map((data) => {
                if (NL.isBloodRelative(data))
                    return `<tr><td>${data.familyRole || 'Relative'}<small>${data.selfProfile}</small></td><td>BLOOD RELATIVE<small>${NL.familyAvailabilityLabel(data)}</small></td><td>${data.encountersLeft.toLocaleString('en-US')}</td><td>${data.giftedEncounters}</td><td>${data.timesMet}</td></tr>`;
                return `<tr><td>${data.name}<small>${data.traits.join(' · ')}</small><details><summary>SELF PROFILE</summary><p>${data.selfProfile}</p></details></td><td>${data.relationship}<small>${data.lifeStatus === 'present' ? data.relationshipState : data.lifeStatus === 'closed' ? 'Permanently absent' : 'Departed · reunion possible'} · ${Math.round(data.strength)}/100</small></td><td>${data.encountersLeft.toLocaleString('en-US')}</td><td>${data.giftedEncounters}</td><td>${data.timesMet}</td></tr>`;
            })
            .join('');
    }

    Object.assign(NL.Game.prototype, {
        fit() {
            this.dpr = Math.min(devicePixelRatio || 1, this.c.MAX_DPR);
            this.canvas.width = Math.round(innerWidth * this.dpr);
            // Preserve room for the field and television in short windows.
            const battle=(this.keeperStory?.phase==='battle' || this.keeperStory?.finalStrike) && this.keeperStory.battle;
            this.viewportHeight = battle?innerHeight:Math.max(innerHeight,700);
            if(battle)battle.fit(innerWidth,innerHeight);
            this.canvas.height = Math.round(this.viewportHeight * this.dpr);
            this.scale = Math.min(
                innerWidth / this.c.WIDTH,
                this.viewportHeight / this.c.HEIGHT
            );
            this.offsetX = (innerWidth - this.c.WIDTH * this.scale) / 2;
            this.offsetY =
                (this.viewportHeight - this.c.HEIGHT * this.scale) / 2;
            const landscape = NL.environment(this.c);
            document.documentElement.style.setProperty(
                '--world-top',
                `${this.offsetY + (landscape.y - landscape.ry) * this.scale}px`
            );
            document.documentElement.style.setProperty(
                '--world-scale',
                this.scale
            );
        },

        updateSpawnAreas() {
            if (!this.world) {
                return;
            }
            const canvasRect = this.canvas.getBoundingClientRect();
            this.world.spawnAvoidAreas = [
                ...document.querySelectorAll(
                    '.panel:not([hidden]), #game-header:not([hidden]), #held-meter:not([hidden]), #context-hint:not([hidden]), #information-panel:not([hidden])'
                )
            ].map((el) => {
                const r = el.getBoundingClientRect();
                return {
                    left:
                        (r.left - canvasRect.left - this.offsetX) / this.scale,
                    right:
                        (r.right - canvasRect.left - this.offsetX) / this.scale,
                    top: (r.top - canvasRect.top - this.offsetY) / this.scale,
                    bottom:
                        (r.bottom - canvasRect.top - this.offsetY) / this.scale
                };
            });
        },

        buildControlPanel() {
            this.ui['developer-controls'].hidden = false;
            this.ui['control-sections'].innerHTML = NL.CONTROL_SECTIONS.map(
                ([title, actions]) =>
                    title === 'ENDINGS'
                        ? `<section class="control-endings"><h3>ENDINGS</h3><div class="control-grid">${actions.map(([action, label]) => `<button data-dev="${action}">${label}</button>`).join('')}</div></section>`
                        : `<details name="control-section" data-section="${title}"><summary>${title}</summary>${title === 'Keeper' ? '<label>Mood <select id="mood-select"><option value="auto">From gameplay</option>' + NL.keeperMoods.map((m,i) => '<option value="'+i+'">'+m.face+'</option>').join('') + '</select></label>' : title === 'Player & world' ? '<div class="control-inputs"><label>Held<input id="dev-held" type="number" min="0" step="1" value="0"></label><label>Collected<input id="dev-total" type="number" min="0" step="1" value="0"></label></div>' : ''}<div class="control-grid">${actions.map(([action, label]) => `<button data-dev="${action}">${label}</button>`).join('')}</div></details>`
            ).join('');
            this.ui['control-sections']
                .querySelector('[data-section="People"] summary')
                .after(this.ui['character-selection']);
            this.ui['mood-select'] = document.getElementById('mood-select');
            this.ui['dev-held'] = document.getElementById('dev-held');
            this.ui['dev-total'] = document.getElementById('dev-total');
        },

        syncUI() {
            document.body.classList.toggle('prologue',this.scene==='first-meeting');
            this.ui['character-collection'].hidden=this.scene!=='collection';
            const endings = NL.ENDING_DEFINITIONS;
            if (this.scene==='achievements' || this.panel==='journal') {
                this.achievementCount = this.discoveredEndings.size;
                this.ui['achievement-count'].textContent =
                    `ENDINGS DISCOVERED: ${this.discoveredEndings.size} / ${endings.length}`;
                this.ui['achievement-locked'].textContent =
                    `UNDISCOVERED: ${endings.length - this.discoveredEndings.size}`;
                this.ui['achievement-list'].replaceChildren(
                    ...endings.map((ending) => {
                        const item = document.createElement('li');
                        const unlocked = this.discoveredEndings.has(ending.id);
                        item.dataset.unlocked = String(unlocked);
                        const memory = unlocked && ending.id==='recreation'
                            ? this.c.CYCLE_PALETTES.map((p,i)=>p.name+' · '+NL.memories[i][0]).join(' / ')
                            : ending.hint;
                        const w=this.world;
                        let progress='',status=unlocked?'Completed':'Locked';
                        if(!unlocked && w && !w.developmentUsed){
                            if(ending.id==='family' && w.television.lettersSeen.size){
                                progress=w.family.letters.filter(d=>d.activated).length+' / 6 letters';status='In progress';
                            }else if(ending.id==='six-seven' && w.sixSevenProgress.sixId){progress='6 / ?';status='Discovered';}
                            else if(ending.id==='time' && w.television.collectionUnlocked){progress=NL.collectionScore(w)+' / '+this.c.COLLECTION_THRESHOLD;status='In progress';}
                        }
                        item.innerHTML = `<span class="achievement-icon ${ending.icon}" aria-hidden="true"></span><div><h3>${status!=='Locked' ? ending.name : '???'}</h3><p>${progress || memory}</p></div><span class="achievement-status">${status}</span>`;
                        return item;
                    })
                );
            }
            this.ui['restored-rule'].hidden=!this.world?.keeperReleased;
            this.ui['background-story-screen'].hidden =
                this.scene !== 'background-story';
            this.ui['achievements-screen'].hidden =
                this.scene !== 'achievements' && this.panel!=='journal';
            this.ui['title-screen'].hidden = this.scene !== 'title';
            this.ui['language-switch'].hidden = this.scene !== 'title' || !!this.panel;
            this.ui['quote-screen'].hidden = this.scene !== 'quote';
            this.ui['open-memory'].hidden=this.scene!=='world' || !!this.world?.endingTriggered ||
                (!!this.keeperStory && !['assistance','rebellion','restored'].includes(this.keeperStory.phase));
            if(this.panel==='memory')NL.renderMemory(this);
            if(this.scene!=='first-meeting')this.ui['meeting-tutorial'].hidden=true;
            if(this.panel==='relationships')this.ui['relationships-identity'].textContent=NL.protagonistIdentity(this.world);
            this.ui['demo-controls'].hidden =
                this.scene !== 'demo' || this.frozen || !!this.panel;
            this.ui['game-header'].hidden = !this.world;
            this.ui['game-footer'].hidden = !this.world;
            this.ui.control.hidden = !this.world;
            this.ui['end-screen'].hidden = this.scene !== 'end';
            this.ui['restart-end'].parentElement.hidden = true;
            this.ui['pause-screen'].hidden = !this.paused || !!this.panel;
            const places = this.ui['epilogue-places'];
            places.hidden = !this.paused || this.scene !== 'world' || !!this.keeperStory ||
                !this.world?.keeperReleased || !!this.world.endingTriggered || !!this.world.sixSevenProgress.pending;
            if (!places.hidden) places.textContent = this.world.places.active ? 'Return to main world' : 'Visit epilogue';
            for (const name of [
                'control',
                'instructions',
                'battle-instructions',
                'create-guide',
                'memory',
                'relationships',
                'credits'
            ]) {
                const panel=this.ui[name+'-panel'],active=this.panel===name;
                if(panel instanceof HTMLDialogElement){
                    if(!active && panel.open)panel.close();
                    panel.hidden=!active;
                    if(active && !panel.open)panel.showModal();
                }else panel.hidden=!active;
            }
            this.ui.wordmark.hidden = [
                'title',
                'achievements',
                'background-story',
                'end'
            ].includes(this.scene);
            this.ui.pause.hidden = ![
                'world',
                'quote',
                'demo',
                'ending',
                'end'
            ].includes(this.scene);
            this.ui.relationships.hidden = !this.world;
            this.ui.pause.textContent = this.paused ? '▶' : '⏸';
            this.ui.pause.setAttribute(
                'aria-label',
                this.paused ? 'Resume' : 'Pause'
            );
            this.ui.pause.setAttribute('aria-pressed', String(this.paused));
            this.ui.pause.title = this.paused ? 'Resume (Esc)' : 'Pause (Esc)';
            this.ui.control.setAttribute(
                'aria-expanded',
                String(this.panel === 'control')
            );
            this.ui['held-meter'].hidden = this.scene !== 'world';
            this.ui['footer-note'].textContent =
                this.scene === 'world'
                    ? ''
                    : 'Version 2.4 · playable test build';
            this.ui['end-screen'].className =
                `overlay ending-${this.endKind || ''}`;
            this.ui['end-title'].innerHTML =
                this.endKind === 'family'
                    ? 'Father and Mother,<br>I love you.'
                    : this.endKind === 'time'
                      ? 'I Am the Universe'
                      : 'The Number Left';
            if (this.endKind === 'six-seven') {
                this.ui['end-title'].textContent = '6 7';
            }
            this.ui['end-caption'].textContent = ['time', 'six-seven'].includes(
                this.endKind
            )
                ? ''
                : 'The Number Left';
            this.ui['title-screen'].inert =
                !!this.panel || this.scene !== 'title';
            this.ui['quote-screen'].inert = !!this.panel || this.paused;
            this.ui['end-screen'].inert = !!this.panel;
            NL.renderInformationPanel(this);
            this.refreshPanels();
        },

        refreshPanels() {
            const w = this.world;
            if (this.panel === 'relationships') {
                const rows = w ? relationshipRows(w) : '';
                // No graph traversal, and preserve the table DOM while its displayed facts are unchanged.
                if (this.relationshipMarkup !== rows) {
                    this.ui['relationship-rows'].innerHTML = rows;
                    this.ui['relationship-empty'].hidden = !!rows;
                    this.relationshipMarkup = rows;
                }
            }
            if (this.panel !== 'control') {
                return;
            }
            const records = w ? [...w.population, ...w.family.letters] : [];
            const signature = records.map((d) => d.id).join('|');
            if (this.selectSignature !== signature) {
                this.ui['selected-person'].innerHTML =
                    '<option value="">Select a person or letter</option>' +
                    records
                        .map(
                            (d) =>
                                `<option value="${d.id}">${d.kind === 'letter' ? d.letter + ' · letter' : d.name}</option>`
                        )
                        .join('');
                this.selectSignature = signature;
            }
            this.ui['selected-person'].value = this.dev.selectedId || '';
            const d = w && this.dev.selected(w);
            this.ui['selected-info'].textContent = d
                ? `${d.name || d.letter} · ${d.encountersLeft} left · ${d.giftedEncounters} gifted\n${NL.isBloodRelative(d) ? 'BLOOD RELATIVE' : d.relationship || d.state} · ${d.permanentlyGone ? 'permanently absent' : NL.isBloodRelative(d) ? NL.familyAvailabilityLabel(d) : d.active ? 'here' : 'away'}`
                : 'No selected character.';
            this.ui['leave-test-world'].hidden = !this.dev.original || !!this.keeperStory;
            this.ui['control-status'].textContent = this.dev.message;
            this.ui['control-world'].textContent = w
                ? `${this.dev.original ? 'Test world · ' : ''}${w.rebellion.unlocked?'Keeper anger '+w.keeper.anger+' / 100 · ':''}${w.time.toFixed(1)}s · ${[...w.views.values()].filter((v) => v.data.kind === 'person').length} here · ${w.player.heldEncounters} held · ${this.paused ? 'paused' : 'live'}`
                : 'No world yet. A world action starts one.';
        },

        updateHUD() {
            const w = this.world;
            const universe = this.scene === 'ending' && this.endKind === 'time';
            const opacity = universe ? this.ending.opacity : 0;
            this.ui['cycle-veil'].hidden = opacity <= 0 || this.frozen;
            this.ui['cycle-veil'].style.opacity = opacity;
            this.ui['universe-caption'].hidden = !universe;
            if (universe)
                this.ui['universe-phase'].textContent = this.ending.caption;
            if (w) {
                const value = w.player.heldEncounters;
                if (this.lastHeld !== value || this.meterWorld !== w) {
                    this.lastHeld = value;
                    this.meterWorld = w;
                    const meter = NL.heldMeterValues(value, this.c);
                    this.ui['held-number'].textContent = value;
                    this.ui['held-meter'].setAttribute(
                        'aria-label',
                        `${value} encounters held`
                    );
                    this.ui['held-unit'].textContent =
                        meter.unit === 1 ? '' : `each mark = ${meter.unit}`;
                    [...this.ui['held-segments'].children].forEach((el, i) =>
                        el.style.setProperty('--fill', `${meter.fills[i] * 100}%`)
                    );
                }
                const pulse = Math.sin(
                    (Math.PI * w.meterPulse.time) / this.c.METER_PULSE_SECONDS
                );
                const direction = w.meterPulse.direction === 'take' ? -1 : 1;
                this.ui['held-meter'].dataset.direction =
                    w.meterPulse.time > 0 ? w.meterPulse.direction : '';
                this.ui['held-segments'].style.transform = this.reducedMotion
                    ? ''
                    : `translateY(${direction * pulse * 3}px)`;
            }
            this.ui.debug.hidden = !this.c.DEBUG || !w;
            if (this.c.DEBUG && w && this.frameCount % 15 === 0) {
                this.ui.debug.textContent = w.population
                    .map(
                        (d) =>
                            `${d.id} ${d.encountersLeft} left / ${d.giftedEncounters} gifts / ${d.relationship}`
                    )
                    .join('\n');
            }
            NL.renderInformationPanel(this);
            if (this.panel && this.frameCount % 12 === 0) {
                this.refreshPanels();
            }
        }
    });
    Object.assign(NL, { relationshipRows });
})();
