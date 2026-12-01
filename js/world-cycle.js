// World palette and cinematic drawing shared by the opening world and the six-colour finale.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});

    function applyCyclePalette(world, number) {
        const palette =
            world.c.CYCLE_PALETTES[
                (number - 1) % world.c.CYCLE_PALETTES.length
            ];
        world.cycle.number = number;
        world.palette = palette;
        world.player.visual.worldColor = palette.body;
        world.player.visual.outlineColor = palette.outline;
        for (const v of world.views.values())
            if (v.data.kind === 'person' && !v.data.template?.svgAsset) v.visual.bodyColor = v.storyColor || v.data.visitorColour || palette.body;
    }

    function drawWorldCracks(ctx, config, amount) {
        if (amount <= 0) return;
        const e = NL.environment(config);
        ctx.save();
        ctx.globalAlpha = amount * 0.65;
        ctx.strokeStyle = '#16231e';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, e.rx, e.ry, -0.035, 0, Math.PI * 2);
        ctx.clip();
        for (let i = 0; i < 11; i++) {
            const angle = i * 2.39996;
            const x = e.x + Math.cos(angle) * e.rx * 0.88;
            const y = e.y + Math.sin(angle) * e.ry * 0.88;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - Math.cos(angle) * 70, y - Math.sin(angle) * 25);
            ctx.lineTo(x - Math.cos(angle) * 95 + 9, y - Math.sin(angle) * 65);
            ctx.lineTo(x - Math.cos(angle) * 145, y - Math.sin(angle) * 85);
            ctx.moveTo(x - Math.cos(angle) * 70, y - Math.sin(angle) * 25);
            ctx.lineTo(
                x - Math.cos(angle) * 60 - 20,
                y - Math.sin(angle) * 40 + 16
            );
            ctx.stroke();
        }
        ctx.restore();
    }
    Object.assign(NL, {
        applyCyclePalette,
        drawWorldCracks
    });
})();
