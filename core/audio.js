// core/audio.js — 音效管理
(function(){
  'use strict';
  // 音效
  var AUDIO_GOOD, AUDIO_PERFECT, AUDIO_AWESOME, AUDIO_UNBELIEVABLE, AUDIO_FABULOUS, AUDIO_MARVELOUS, AUDIO_WRONG;
  var AUDIO_LEGENDARY, AUDIO_UNSTOPPABLE, AUDIO_GODLIKE, AUDIO_TRANSCENDENT, AUDIO_OMNIPOTENT;

  function initAudio() {
    try {
      AUDIO_GOOD = new Audio('assets/sounds/good.ogg');
      AUDIO_PERFECT = new Audio('assets/sounds/perfect.ogg');
      AUDIO_AWESOME = new Audio('assets/sounds/awesome.ogg');
      AUDIO_UNBELIEVABLE = new Audio('assets/sounds/unbelievable.ogg');
      AUDIO_FABULOUS = new Audio('assets/sounds/fabulous.ogg');
      AUDIO_MARVELOUS = new Audio('assets/sounds/marvelous.ogg');
      AUDIO_LEGENDARY = new Audio('assets/sounds/legendary.ogg');
      AUDIO_UNSTOPPABLE = new Audio('assets/sounds/unstoppable.ogg');
      AUDIO_GODLIKE = new Audio('assets/sounds/godlike.ogg');
      AUDIO_TRANSCENDENT = new Audio('assets/sounds/transcendent.ogg');
      AUDIO_OMNIPOTENT = new Audio('assets/sounds/omnipotent.ogg');
      AUDIO_WRONG = new Audio('assets/sounds/wrong.ogg');
      AUDIO_GOOD.volume = 0.6;
      AUDIO_PERFECT.volume = 0.7;
      AUDIO_AWESOME.volume = 0.75;
      AUDIO_UNBELIEVABLE.volume = 0.8;
      AUDIO_FABULOUS.volume = 0.85;
      AUDIO_MARVELOUS.volume = 0.9;
      AUDIO_LEGENDARY.volume = 0.9;
      AUDIO_UNSTOPPABLE.volume = 0.9;
      AUDIO_GODLIKE.volume = 0.9;
      AUDIO_TRANSCENDENT.volume = 0.9;
      AUDIO_OMNIPOTENT.volume = 0.9;
      AUDIO_WRONG.volume = 0.7;
    } catch (e) { /* noop */ }
  }
  function playGood() {
    try {
      if (!AUDIO_GOOD) initAudio();
      AUDIO_GOOD.currentTime = 0;
      AUDIO_GOOD.play().catch(() => {});
    } catch (e) {}
  }
  function playPerfect() {
    try {
      if (!AUDIO_PERFECT) initAudio();
      AUDIO_PERFECT.currentTime = 0;
      AUDIO_PERFECT.play().catch(() => {});
    } catch (e) {}
  }
  function playAwesome() {
    try {
      if (!AUDIO_AWESOME) initAudio();
      AUDIO_AWESOME.currentTime = 0;
      AUDIO_AWESOME.play().catch(() => {});
    } catch (e) {}
  }
  function playUnbelievable() {
    try {
      if (!AUDIO_UNBELIEVABLE) initAudio();
      AUDIO_UNBELIEVABLE.currentTime = 0;
      AUDIO_UNBELIEVABLE.play().catch(() => {});
    } catch (e) {}
  }
  function playFabulous() {
    try {
      if (!AUDIO_FABULOUS) initAudio();
      AUDIO_FABULOUS.currentTime = 0;
      AUDIO_FABULOUS.play().catch(() => {});
    } catch (e) {}
  }
  function playMarvelous() {
    try {
      if (!AUDIO_MARVELOUS) initAudio();
      AUDIO_MARVELOUS.currentTime = 0;
      AUDIO_MARVELOUS.play().catch(() => {});
    } catch (e) {}
  }
  function playOmnipotent() {
    try {
      if (!AUDIO_OMNIPOTENT) {
        AUDIO_OMNIPOTENT = new Audio('assets/sounds/omnipotent.ogg');
        AUDIO_OMNIPOTENT.volume = 0.9;
      }
      AUDIO_OMNIPOTENT.currentTime = 0;
      AUDIO_OMNIPOTENT.play().catch(() => {});
    } catch (e) {}
  }
  function playLegendary() {
    try {
      if (!AUDIO_LEGENDARY) initAudio();
      AUDIO_LEGENDARY.currentTime = 0;
      AUDIO_LEGENDARY.play().catch(() => {});
    } catch (e) {}
  }
  function playUnstoppable() {
    try {
      if (!AUDIO_UNSTOPPABLE) initAudio();
      AUDIO_UNSTOPPABLE.currentTime = 0;
      AUDIO_UNSTOPPABLE.play().catch(() => {});
    } catch (e) {}
  }
  function playGodlike() {
    try {
      if (!AUDIO_GODLIKE) initAudio();
      AUDIO_GODLIKE.currentTime = 0;
      AUDIO_GODLIKE.play().catch(() => {});
    } catch (e) {}
  }
  function playTranscendent() {
    try {
      if (!AUDIO_TRANSCENDENT) initAudio();
      AUDIO_TRANSCENDENT.currentTime = 0;
      AUDIO_TRANSCENDENT.play().catch(() => {});
    } catch (e) {}
  }
  function playWrong() {
    try {
      if (!AUDIO_WRONG) initAudio();
      AUDIO_WRONG.currentTime = 0;
      AUDIO_WRONG.play().catch(() => {});
    } catch (e) {}
  }

  // 暴露到全局，供其他模块调用
  window.initAudio = initAudio;
  window.playGood = playGood;
  window.playPerfect = playPerfect;
  window.playAwesome = playAwesome;
  window.playUnbelievable = playUnbelievable;
  window.playFabulous = playFabulous;
  window.playMarvelous = playMarvelous;
  window.playOmnipotent = playOmnipotent;
  window.playLegendary = playLegendary;
  window.playUnstoppable = playUnstoppable;
  window.playGodlike = playGodlike;
  window.playTranscendent = playTranscendent;
  window.playWrong = playWrong;
})();
