// OPENING — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    class QuoteScene {
        constructor(c) {
            this.c = c;
            this.time = 0;
        }

        get duration() {
            const q = this.c.QUOTE;
            return q.LANDING_FADE + q.HOLD_SECONDS + q.FADE_SECONDS;
        }

        get opacity() {
            const q = this.c.QUOTE;
            return (
                NL.smooth((this.time - q.LANDING_FADE) / q.LANDING_FADE) *
                (1 -
                    NL.smooth(
                        (this.time - q.LANDING_FADE - q.HOLD_SECONDS) /
                            q.FADE_SECONDS
                    ))
            );
        }

        skip() {
            this.continuing=true;
            this.time = Math.max(
                this.time,
                this.c.QUOTE.LANDING_FADE + this.c.QUOTE.HOLD_SECONDS
            );
        }

        update(dt,automatic=false) {
            const hold=this.c.QUOTE.LANDING_FADE+this.c.QUOTE.HOLD_SECONDS;
            this.time=automatic || this.continuing ? this.time+dt : Math.min(hold,this.time+dt);
        }
    }

    function gameplayDemoFrame(time, config) {
        // Keep the original beats and fade, compressed onto the tutorial clock only.
        time *= 7.5 / config.DEMO_SECONDS;
        const take = NL.smooth((time - 1.8) / 0.7);
        const give = NL.smooth((time - 4.4) / 0.7);
        const approach = NL.smooth((time - 0.6) / 1.0);
        const cross = NL.smooth((time - 2.8) / 1.4);
        const playerX =
            time < 2.8 ? NL.lerp(550, 394, approach) : NL.lerp(394, 736, cross);
        const held = time >= 2.5 && time < 5.1 ? 1 : 0;
        const opacity =
            NL.smooth(time / 0.6) * (1 - NL.smooth((time - 6.6) / (7.5 - 6.6)));
        return {
            playerX,
            held,
            sourceCount: time < 2.5 ? 3 : 2,
            recipientCount: time < 5.1 ? 4 : 5,
            recipientOpacity: NL.lerp(0.32, 1, give),
            take,
            give,
            opacity,
            label:
                time >= 1.3 && time < 2.8
                    ? 'J · TAKE'
                    : time >= 4.1 && time < 5.6
                      ? 'K · GIVE'
                      : time>=5.6?'FRIENDS':time<1.3?'Click to approach':'',
            moving: (time > 0.6 && time < 1.6) || (time > 2.8 && time < 4.2)
        };
    }

    function drawGameplayDemo(ctx, time, config, reducedMotion) {
        const demo = gameplayDemoFrame(time, config);
        const phase = (time * 7.5) / config.DEMO_SECONDS;
        // The isolated demonstration keeps its original centered stage.
        NL.drawBackground(ctx, {
            ...config,
            ENVIRONMENT: {
                RADIUS_X: 450,
                RADIUS_Y: 226,
                CENTER_Y: 378 / config.HEIGHT
            }
        });
        // Enlarge this small cast for the demonstration; ordinary gameplay keeps its scale.
        ctx.save();
        ctx.translate(config.WIDTH / 2, config.HEIGHT * 0.55);
        ctx.scale(2, 2);
        ctx.translate(-550, -400);
        function figure(x, count, opacity, isPlayer = false) {
            return {
                x,
                y: 400,
                opacity,
                isPlayer,
                visual: { ...config.BODY, bodyColor: isPlayer ? config.ASSIMILATION.BLACK : config.BODY.bodyColor, outlineColor: config.CYCLE_PALETTES[0].outline },
                moving: isPlayer && demo.moving,
                step: time * 11,
                feedback: 0,
                data: isPlayer
                    ? undefined
                    : { encountersLeft: count, visualStage: 0 }
            };
        }
        NL.drawCharacter(
            ctx,
            figure(350, demo.sourceCount, 1),
            config,
            reducedMotion
        );
        const friendX=phase>5.6?780-20*NL.smooth((phase-5.6)/.9):780;
        if(NL.guideFigure?.complete && NL.guideFigure.naturalWidth){
            ctx.drawImage(NL.guideFigure,friendX-14,365,30,36);
            ctx.textAlign='center';ctx.fillStyle=config.PALETTE.ink;ctx.font='14px Arial';NL.drawLabel(ctx,demo.recipientCount,friendX,354);
        }else NL.drawCharacter(ctx,figure(friendX,demo.recipientCount,1),config,reducedMotion);
        if(phase<1.7 || phase>5.6){
            ctx.strokeStyle='#709f97';ctx.beginPath();ctx.ellipse(phase<1.7?394:demo.playerX,402,10+phase%1*7,4,0,0,Math.PI*2);ctx.stroke();
        }
        NL.drawCharacter(
            ctx,
            figure(demo.playerX, null, 1, true),
            config,
            reducedMotion
        );
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = config.PALETTE.ink;
        ctx.font = '12px Arial, sans-serif';
        NL.drawLabel(ctx,`HELD ${demo.held}`, demo.playerX, 335);
        ctx.font = '16px Arial, sans-serif';
        NL.drawLabel(ctx,demo.label, config.WIDTH / 2, 485);
        let progress = null;
        let fromX;
        let toX;
        let fromY;
        let toY;
        if (phase >= 1.8 && phase < 2.5) {
            progress = demo.take;
            fromX = 350;
            toX = demo.playerX;
            fromY = 355;
            toY = 330;
        } else if (phase >= 4.4 && phase < 5.1) {
            progress = demo.give;
            fromX = demo.playerX;
            toX = 780;
            fromY = 330;
            toY = 355;
        }
        if (progress !== null) {
            ctx.font = '21px Georgia, serif';
            NL.drawLabel(ctx,
                '1',
                NL.lerp(fromX, toX, progress),
                NL.lerp(fromY, toY, progress) -
                    Math.sin(progress * Math.PI) * 18
            );
        }
        ctx.restore();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 1 - demo.opacity;
        ctx.fillStyle = config.PALETTE.paper;
        ctx.fillRect(0, 0, config.WIDTH, config.HEIGHT);
        ctx.restore();
    }
    function drawMeetingLesson(ctx,time,reducedMotion){
        const t=(time*1.65)%12;
        const take=t>=3,give=t>=7;
        const slide=value=>reducedMotion?Number(value>=1):NL.smooth(NL.clamp(value,0,1));
        const follow=slide((t-10.5)/1.25);
        const playerX=270-85*slide(t/1.8)+243*slide((t-4)/2.4)-58*follow;
        ctx.clearRect(0,0,660,245);
        ctx.fillStyle='#e1e6d6';ctx.beginPath();ctx.ellipse(330,147,298,63,0,0,Math.PI*2);ctx.fill();
        ctx.textAlign='center';ctx.font='26px Georgia';ctx.fillStyle='#315247';
        const actors=[[150,take?2:3],[478-58*follow,give?5:4],[playerX,null]];
        for(const [x,count] of actors){
            if(NL.guideFigure?.naturalWidth){
                ctx.save();if(count===null)ctx.filter='brightness(.16)';
                ctx.drawImage(NL.guideFigure,x-30,94,60,70);ctx.restore();
            }
            if(count!==null)NL.drawLabel(ctx,count,x,85);
        }
        ctx.fillStyle='#283f37';ctx.font='21px Arial';
        NL.drawLabel(ctx,'TIME HELD   '+(take&&!give?1:0),330,30);
        ctx.strokeStyle='#56877b';ctx.lineWidth=2;ctx.beginPath();
        ctx.ellipse(t<4?185:428-58*follow,164,18,5,0,0,Math.PI*2);ctx.stroke();
        if(t<1.6 && NL.guideMouse.naturalWidth){
            ctx.drawImage(NL.guideMouse,195,165,25,25);
            ctx.beginPath();ctx.ellipse(185,164,8+t*10,3+t*3,0,0,Math.PI*2);ctx.stroke();
        }
        const cue=t<2?'Click the ground to approach':t<4?'J   ·   Take one meeting':t<6.5?'Walk to someone else':
            t<8.5?'K   ·   Give the fifth meeting':t<10.5?'Five meetings · A new friend':'Your friend walks with you';
        NL.drawLabel(ctx,cue,330,228);
    }
    function drawCreateLesson(ctx,time,c,reducedMotion) {
        const hold=c.CREATE_HOLD_SECONDS, t=time%(hold+3.8);
        const ready=t>=hold+1.2, progress=NL.clamp(t/1.2,0,1);
        ctx.clearRect(0,0,660,185);
        ctx.fillStyle='#e1e6d6';ctx.beginPath();ctx.ellipse(330,121,271,42,0,0,Math.PI*2);ctx.fill();
        ctx.textAlign='center';ctx.fillStyle='#315247';ctx.font='20px Arial';
        NL.drawLabel(ctx,'TIME HELD   0',330,25);
        if(NL.guideFigure?.naturalWidth){
            ctx.drawImage(NL.guideFigure,360,63,43,73);
            ctx.save();ctx.filter='brightness(.16)';
            ctx.drawImage(NL.guideFigure,200+94*(reducedMotion?1:NL.smooth(progress)),63,43,73);ctx.restore();
        }
        ctx.font='26px Georgia';NL.drawLabel(ctx,ready?'4':'3',381,58);
        if(ready){ctx.font='18px Arial';NL.drawLabel(ctx,'+1',413,64);}
        ctx.font='17px Arial';NL.drawLabel(ctx,ready?'One new meeting':t<1.2?'Approach':'Hold SPACE',330,179);
    }
    Object.assign(NL, { drawCreateLesson, drawMeetingLesson, QuoteScene, gameplayDemoFrame, drawGameplayDemo });
})();
