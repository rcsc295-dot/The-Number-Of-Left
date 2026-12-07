// Each reading gate owns its completion callback. Scene clocks resume on dismissal.
(function (NL) {
    'use strict';
    function setClickCue(button, ready) {
        const state = String(ready);
        if (button.dataset.ready !== state) button.dataset.ready = state;
        const label = button.querySelector('.click-cue-label');
        const text = NL.t(ready ? 'Click to continue' : 'Click to reveal text');
        if (label.textContent !== text) label.textContent = text;
    }

    class Dialogue {
        constructor(game) {
            this.game = game;
            this.panel = game.ui['dialogue-panel'];
            this.next = game.ui['dialogue-next'];
            const icon = game.ui['dialogue-click-icon'];
            for (const button of document.querySelectorAll('button.click-cue'))
                button.prepend(icon.content.cloneNode(true));
            this.panel.addEventListener('click', event => {
                if (event.button !== 0) return;
                event.stopPropagation();
                this.advance();
            });
        }
        open({name='Narrator', colour='#e2e5cb', portrait, words, done}) {
            this.line = {name, colour, portrait, words, done};
            this.fraction = 0;
            if (this.game.panel === 'control' && !this.game.keeperStory?.preview) {
                this.game.panel = null;
                this.game.syncUI();
            }
            this.panel.dataset.scene = this.game.keeperStory?.phase || this.game.scene;
            this.game.input.releaseAll();
            this.panel.hidden = false;
            this.panel.style.setProperty('--voice', colour);
            if (!this.game.panel) this.next.focus({preventScroll:true});
            const canvas=this.game.ui['dialogue-portrait'];
            const ctx=canvas.getContext('2d');
            ctx.clearRect(0,0,canvas.width,canvas.height);
            const line=this.line;
            const image=portrait ? new Image() : NL.guideFigure;
            const paint=()=>{
                if(this.line!==line)return;
                const scale=Math.min(canvas.width/image.naturalWidth,canvas.height/image.naturalHeight);
                const width=image.naturalWidth*scale, height=image.naturalHeight*scale;
                ctx.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
                if(!portrait){
                    ctx.globalCompositeOperation='source-in';ctx.fillStyle=colour;
                    ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';
                }
            };
            if(portrait)image.src=portrait;
            if(image.naturalWidth)paint();else image.addEventListener('load',paint,{once:true});
            this.render();
        }
        render(){
            if(!this.line)return;
            const u=this.game.ui, {name,words}=this.line;
            const letters=Array.from(NL.t(words));
            u['dialogue-speaker'].textContent=NL.t(name);
            u['dialogue-line'].textContent=letters.slice(0,Math.floor(this.fraction*letters.length)).join('');
            setClickCue(this.next, this.fraction >= 1);
        }
        tick(dt){
            if(this.fraction>=1)return;
            this.fraction=Math.min(1,this.fraction+dt/(Math.max(1,Array.from(NL.t(this.line.words)).length)*this.game.c.DIALOGUE.CHAR_SECONDS));
            this.render();
        }
        advance(){
            if(!this.line || this.game.panel || this.game.paused || this.game.keeperStory?.paused)return;
            if(this.fraction<1){this.fraction=1;this.render();return;}
            const done=this.line.done;
            this.close();this.game.canvas.focus({preventScroll:true});done?.();
        }
        close(){this.line=null;this.panel.hidden=true;this.game.input.releaseAll();}
    }
    NL.Dialogue=Dialogue;
    NL.setClickCue=setClickCue;
})(globalThis.NumberLeft);

(function(NL){
    NL.renderMemory=function(g){
        const w=g.world,u=g.ui;
        u['memory-identity'].textContent=NL.protagonistIdentity(w);
        const earned=id=>w.completedEndings.has(id)||(!w.developmentUsed && g.discoveredEndings.has(id));
        const records=[
            ['FAMILY','At their table, there was always room for one more.'],
            ['SIX SEVEN','One meeting passed from hand to hand. I remember choosing to give it.']
        ];
        const fragments=[earned('family'),earned('six-seven')];
        u['memory-objective'].textContent=w.keeperReleased?'She will not return. These memories are mine. I can choose whom to walk beside.':
            w.rebellion.unlocked?'Keeper made her and promised me a reunion he could never give. I choose to break the cycle.':
            'Keeper promised to bring her back if I collected 35 meetings.';
        const archived = w.historyBeforeRecreation;
        u['memory-score'].textContent = NL.t(archived ? 'Meetings collected before Re-Creation' : 'Meetings collected') +
            ' · ' + (archived?.collectedMeetings ?? NL.collectionScore(w)) + ' / ' + w.c.COLLECTION_THRESHOLD;
        u['fragment-count'].textContent=NL.t('Memory fragments')+' · '+fragments.filter(Boolean).length+' / 2';
        u['memory-fragments'].replaceChildren(...records.map(([name,line],i)=>{
            const li=document.createElement('li');
            li.textContent=NL.t(name)+' — '+NL.t(fragments[i]?line:'Still missing');return li;
        }));
    };
})(globalThis.NumberLeft);
