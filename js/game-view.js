// GAME-VIEW — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});

    Object.assign(NL.Game.prototype, {
        renderWorld() {
            const w = this.world;
            const c = this.c;
            const ctx = this.ctx;
            NL.drawBackground(ctx, { ...c, PALETTE: { ...c.PALETTE, wash: w.environmentWash || w.palette.wash } });
            if (this.keeperStory?.drawScene(ctx)) return;
            if (this.scene === 'world' && w.places.active) NL.drawPlaces(ctx, w);
            if (this.endKind === 'six-seven') {
                NL.drawSixSevenEnding(ctx, w, this.reducedMotion);
                return;
            }
            if (w.player.moveTarget && this.playing) {
                const target = w.player.moveTarget;
                ctx.save();
                ctx.strokeStyle = '#31524770';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(target.x, target.y, 8, 4, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
            if (w.selected && this.playing) {
                ctx.strokeStyle = '#31524770';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(
                    w.selected.x,
                    w.selected.y + 2,
                    w.selected.data.kind === 'letter' ? 23 : 17,
                    8,
                    0,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
            }
            w.drawList.length = 0;
            w.drawList.push(w.player);
            const figures =
                this.scene === 'ending' && this.endKind === 'time' && this.ending.phase !== 'dawn'
                    ? this.ending.figures
                    : w.views.values();
            for (const v of figures) {
                if (!(this.endKind === 'family' && v.data.kind === 'letter')) {
                    w.drawList.push(v);
                }
            }
            w.drawList.sort((a, b) => a.y - b.y);
            if (this.scene === 'ending' && this.endKind === 'time') {
                w.drawList.splice(w.drawList.indexOf(w.player), 1);
                w.drawList.push(w.player);
            }
            for (const v of w.drawList) {
                if (v.opacity <= 0) continue;
                if (v.data?.kind === 'letter') {
                    NL.drawLetter(ctx, v, c);
                    continue;
                }
                if(w.visitors && v.highlightUntil>w.time){
                    ctx.save();ctx.strokeStyle='#b59751';ctx.setLineDash([3,4]);ctx.beginPath();
                    ctx.ellipse(v.x,v.y-15,20,30,0,0,Math.PI*2);ctx.stroke();ctx.restore();
                }
                const opacity = v.opacity;
                v.opacity *= NL.clamp(
                    Math.min(
                        v.x + c.RETURN.MARGIN,
                        c.WIDTH + c.RETURN.MARGIN - v.x
                    ) / c.RETURN.MARGIN,
                    0,
                    1
                );
                NL.drawCharacter(
                    ctx,
                    v,
                    c,
                    this.reducedMotion,
                    this.scene === 'ending' && this.endKind === 'time'
                        ? null
                        : undefined
                );
                if (
                    v.state === 'farewell' &&
                    v.farewellTime >= 0 &&
                    v.opacity > 0.05
                ) {
                    ctx.save();
                    ctx.globalAlpha = v.opacity;
                    ctx.fillStyle = c.PALETTE.ink;
                    ctx.font = '10px Georgia';
                    ctx.textAlign = 'center';
                    NL.drawLabel(ctx,
                        v.data.relationship === 'FRIEND' ||
                            NL.isBloodRelative(v.data)
                            ? v.data.name
                            : 'Someone',
                        v.x,
                        v.y - 51
                    );
                    ctx.restore();
                }
                v.opacity = opacity;
            }
            const theft = w.visitorLoss;
            if (theft?.until > w.time && this.scene === 'world') {
                const remaining = theft.until - w.time;
                ctx.save();
                ctx.globalAlpha = Math.min(1, remaining / 0.35);
                ctx.fillStyle = '#a43a32';
                ctx.font = 'bold 18px Georgia';
                ctx.textAlign = 'center';
                NL.drawLabel(ctx, '−' + theft.amount, theft.x, theft.y - 42 - (1.1 - remaining) * 18);
                ctx.restore();
            }
            if (this.endKind === 'family' && this.scene === 'ending') {
                w.family.render(ctx, this.reducedMotion);
                return;
            }
            if (this.scene === 'ending' && this.endKind === 'time')
                NL.drawWorldCracks(ctx, c, this.ending.opacity);
            const fade = w.openingFade && !this.keeperStory && w.cycle.number === 1 ? 1 - NL.smooth(w.time / 0.8) : 0;
            if (fade > 0 && !this.endKind) {
                ctx.save();
                ctx.globalAlpha = fade;
                ctx.fillStyle = c.PALETTE.paper;
                ctx.fillRect(0, 0, c.WIDTH, c.HEIGHT);
                ctx.restore();
            }
        },

        render() {
            const ctx = this.ctx;
            const c = this.c;
            if (this.scene === 'quote') {
                this.ui['quote-screen'].style.opacity = this.quote.opacity;
            }
            ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            ctx.fillStyle = c.PALETTE.paper;
            ctx.fillRect(0, 0, innerWidth, this.viewportHeight);
            ctx.translate(this.offsetX, this.offsetY);
            ctx.scale(this.scale, this.scale);
            if(this.scene==='first-meeting') NL.drawMeeting(this,ctx);
            else if (this.scene === 'demo') {
                NL.drawGameplayDemo(ctx, this.demo.time, c, this.reducedMotion);
            } else if (
                this.scene === 'world' ||
                this.scene === 'world-guide' ||
                this.scene === 'ending' ||
                (this.scene === 'end' &&
                    ['time', 'six-seven'].includes(this.endKind))
            ) {
                this.renderWorld();
            } else if (this.scene === 'end') {
                ctx.fillStyle = c.PALETTE.paper;
                ctx.fillRect(0, 0, c.WIDTH, c.HEIGHT);
            }
            const endingFade = this.scene === 'end' ? this.endingFade() : 0;
            this.ui['end-screen'].style.opacity = 1 - endingFade;
            if (endingFade > 0) {
                ctx.save();
                ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
                ctx.globalAlpha = endingFade;
                ctx.fillStyle = c.PALETTE.paper;
                ctx.fillRect(0, 0, innerWidth, this.viewportHeight);
                ctx.restore();
            }
            if (this.panel === 'instructions') {
                const demo = this.ui['instruction-demo'].getContext('2d');
                NL.drawMeetingLesson(demo,this.instructionDemoTime,this.reducedMotion);
            }
            if(this.panel==='create-guide') NL.drawCreateLesson(this.ui['create-demo'].getContext('2d'),
                this.instructionDemoTime,c,this.reducedMotion);
            NL.showVisitorNotice(this);
            this.updateHUD();
        }
    });
})();
