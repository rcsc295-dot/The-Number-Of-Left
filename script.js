// Local-file and GitHub Pages entry point. No module loader or build step.
(function () {
    'use strict';
    if (typeof module !== 'undefined' && module.exports) {
        require('./js/npc-svg.js');
        require('./js/config.js');
        require('./js/math.js');
        require('./js/characters.js');
        require('./js/input.js');
        require('./js/player.js');
        require('./js/world.js');
        require('./js/encounters.js');
        require('./js/hints.js');
        require('./js/family.js');
        require('./js/recurrence.js');
        require('./js/world-cycle.js');
        require('./js/endings.js');
        require('./js/six-seven.js');
        require('./js/rendering.js');
        require('./js/opening.js');
        require('./js/developer.js');
        require('./js/keeper-temper.js');
        require('./js/first-meeting.js');
        require('./js/restored-visitors.js');
        require('./js/forgotten-six.js');
        require('./js/companion-abilities.js');
        require('./js/keeper-attacks.js');
        require('./js/confrontation-stage.js');
        require('./js/keeper-story.js');
        require('./js/character-collection.js');
        require('./js/zh.js');
        require('./js/locale.js');
        require('./js/dialogue.js');
        require('./js/game.js');
        require('./js/interface.js');
        require('./js/controls.js');
        require('./js/game-view.js');
        require('./js/environment.js');
        require('./js/identity.js');
        require('./js/economy.js');
        require('./js/narrative.js');
        require('./js/social-events.js');
        require('./js/social-clock.js');
        require('./js/information-panel.js');
        require('./js/following.js');
        require('./js/social-graph.js');
        require('./js/world-events.js');
        module.exports = globalThis.NumberLeft;
        return;
    }
    const NL = globalThis.NumberLeft;
    NL.validateConfig(NL.CONFIG);
    const start = document.getElementById('start');
    const startLabel = start.textContent;
    start.disabled = true;
    start.textContent = 'Loading characters…';
    const keeperArt = NL.keeperMoods.map(({face}) => {
        const image = new Image();
        image.src = 'assets/SVG/keeper/' + face + '.svg';
        return image.decode();
    });
    const fractures=['hairline','branching','edge_detail','large','debris','broken_ground'].map(name=>{
        const image=new Image();image.src='assets/SVG/effects/fracture_'+name+'.svg';return image;
    });
    NL.visitorImages=new Map(NL.restoredVisitors.map(entry=>{
        const img=new Image();img.src=entry.art;return [entry.id,img];
    }));
    Promise.all([...Array.from(NL.visitorImages.values(),img=>img.decode()),NL.prepareNpcArt(), ...keeperArt, ...fractures.map(image=>image.decode())]).then(
        () => {
            NL.battleFractures=fractures.map(image=>{
                const layer=document.createElement('canvas');
                layer.width=256;layer.height=Math.max(64,Math.round(256*image.naturalHeight/image.naturalWidth));
                const ctx=layer.getContext('2d');
                ctx.drawImage(image,0,0,layer.width,layer.height);
                ctx.globalCompositeOperation='source-in';
                ctx.fillStyle='#bdbaaa';ctx.fillRect(0,0,layer.width,layer.height);
                return layer;
            });
            start.disabled = false;
            start.textContent = startLabel;
            const game = new NL.Game();
            if (NL.CONFIG.DEBUG)
                window.numberLeftDebug = { game, CONFIG: NL.CONFIG };
        },
        (error) => {
            // Asset decoding is asynchronous: show a visible failure instead of starting with missing people.
            console.error('Character artwork could not load.', error);
            start.disabled = true;
            start.textContent = 'Artwork could not load. Please reload.';
        }
    );
})();
