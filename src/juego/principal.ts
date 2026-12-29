import * as Phaser from 'phaser';

class Portada extends Phaser.Scene {
  create(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, 'Road to Eureka', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        color: '#f5d76e',
      })
      .setOrigin(0.5);
  }
}

new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'juego',
  width: 800,
  height: 600,
  backgroundColor: '#1d2733',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Portada,
});
