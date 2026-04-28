let gl;

function isPercentage(str) {
  return str[str.length - 1] === '%';
}

function loadConfig() {
  const canvas = document.createElement('canvas');
  gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (!gl) return null;

  const extensions = {};
  [
    'OES_texture_float',
    'OES_texture_half_float',
    'OES_texture_float_linear',
    'OES_texture_half_float_linear',
  ].forEach((name) => {
    const ext = gl.getExtension(name);
    if (ext) extensions[name] = ext;
  });

  if (!extensions.OES_texture_float) return null;

  const configs = [];
  function createConfig(type, glType, arrayType) {
    const name = `OES_texture_${type}`;
    const nameLinear = `${name}_linear`;
    const linearSupport = nameLinear in extensions;
    const cfgExts = [name];
    if (linearSupport) cfgExts.push(nameLinear);
    return { type: glType, arrayType, linearSupport, extensions: cfgExts };
  }

  configs.push(createConfig('float', gl.FLOAT, Float32Array));
  if (extensions.OES_texture_half_float) {
    configs.push(
      createConfig(
        'half_float',
        extensions.OES_texture_half_float.HALF_FLOAT_OES,
        null
      )
    );
  }

  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let cfg = null;
  for (let i = 0; i < configs.length; i++) {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      32,
      32,
      0,
      gl.RGBA,
      configs[i].type,
      null
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
      cfg = configs[i];
      break;
    }
  }
  return cfg;
}

function createImageData(width, height) {
  try {
    return new ImageData(width, height);
  } catch (e) {
    const canvas = document.createElement('canvas');
    return canvas.getContext('2d').createImageData(width, height);
  }
}

function translateBackgroundPosition(value) {
  const parts = value.split(' ');
  if (parts.length === 1) {
    switch (value) {
      case 'center':
        return ['50%', '50%'];
      case 'top':
        return ['50%', '0'];
      case 'bottom':
        return ['50%', '100%'];
      case 'left':
        return ['0', '50%'];
      case 'right':
        return ['100%', '50%'];
      default:
        return [value, '50%'];
    }
  }
  return parts.map((part) => {
    switch (part) {
      case 'center':
        return '50%';
      case 'top':
      case 'left':
        return '0';
      case 'right':
      case 'bottom':
        return '100%';
      default:
        return part;
    }
  });
}

function createProgram(vertexSource, fragmentSource) {
  function compileSource(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error('compile error: ' + gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  const program = {};
  program.id = gl.createProgram();
  gl.attachShader(program.id, compileSource(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(
    program.id,
    compileSource(gl.FRAGMENT_SHADER, fragmentSource)
  );
  gl.linkProgram(program.id);
  if (!gl.getProgramParameter(program.id, gl.LINK_STATUS)) {
    throw new Error('link error: ' + gl.getProgramInfoLog(program.id));
  }
  program.uniforms = {};
  program.locations = {};
  gl.useProgram(program.id);
  gl.enableVertexAttribArray(0);
  const regex = /uniform (\w+) (\w+)/g;
  const shaderCode = vertexSource + fragmentSource;
  let match;
  while ((match = regex.exec(shaderCode)) !== null) {
    const name = match[2];
    program.locations[name] = gl.getUniformLocation(program.id, name);
  }
  return program;
}

function extractUrl(value) {
  if (!value) return null;
  const m = /url\(["']?([^"']*)["']?\)/.exec(value);
  return m ? m[1] : null;
}

function isDataUri(url) {
  return !!(url && url.match(/^data:/));
}

function getOffset(el) {
  const rect = el.getBoundingClientRect();
  return {
    left: rect.left + window.pageXOffset,
    top: rect.top + window.pageYOffset,
    width: el.clientWidth,
    height: el.clientHeight,
  };
}

let styleInjected = false;
function injectStyleOnce() {
  if (styleInjected) return;
  styleInjected = true;
  const style = document.createElement('style');
  style.textContent = '.water-ripples { position: relative; z-index: 0; }';
  document.head.prepend(style);
}

export default class WaterRipples {
  constructor(el, options) {
    const opts = {
      imageUrl: null,
      resolution: 256,
      dropRadius: 20,
      perturbance: 0.03,
      interactive: true,
      crossOrigin: '',
      ...options,
    };

    if (!WaterRipples._config) {
      WaterRipples._config = loadConfig();
      WaterRipples._transparentPixels = createImageData(32, 32);
    }
    const config = WaterRipples._config;
    if (!config) {
      throw new Error(
        'Your browser does not support WebGL or the required extensions.'
      );
    }

    injectStyleOnce();

    this.el = el;
    this.interactive = opts.interactive;
    this.resolution = opts.resolution;
    this.textureDelta = new Float32Array([
      1 / this.resolution,
      1 / this.resolution,
    ]);
    this.perturbance = opts.perturbance;
    this.dropRadius = opts.dropRadius;
    this.crossOrigin = opts.crossOrigin;
    this.imageUrl = opts.imageUrl;

    const canvas = document.createElement('canvas');
    canvas.width = el.clientWidth;
    canvas.height = el.clientHeight;
    canvas.style.cssText =
      'position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;';
    this.canvas = canvas;

    el.classList.add('water-ripples');
    el.appendChild(canvas);

    this.context = gl =
      canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    config.extensions.forEach((name) => gl.getExtension(name));

    this.updateSize = this.updateSize.bind(this);
    window.addEventListener('resize', this.updateSize);

    this.textures = [];
    this.framebuffers = [];
    this.bufferWriteIndex = 0;
    this.bufferReadIndex = 1;

    const arrayType = config.arrayType;
    const textureData = arrayType
      ? new arrayType(this.resolution * this.resolution * 4)
      : null;

    for (let i = 0; i < 2; i++) {
      const texture = gl.createTexture();
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        config.linearSupport ? gl.LINEAR : gl.NEAREST
      );
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MAG_FILTER,
        config.linearSupport ? gl.LINEAR : gl.NEAREST
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        this.resolution,
        this.resolution,
        0,
        gl.RGBA,
        config.type,
        textureData
      );
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0
      );
      this.textures.push(texture);
      this.framebuffers.push(framebuffer);
    }

    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      gl.STATIC_DRAW
    );

    this.initShaders();
    this.initTexture();
    this.setTransparentTexture();
    this.loadImage();

    gl.clearColor(0, 0, 0, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.visible = true;
    this.running = true;
    this.destroyed = false;

    this.setupPointerEvents();

    const step = () => {
      if (this.destroyed) return;
      this.step();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  bindTexture(texture, unit) {
    gl.activeTexture(gl.TEXTURE0 + (unit || 0));
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  setupPointerEvents() {
    const enabled = () => this.visible && this.running && this.interactive;
    const drop = (pointer, big) => {
      if (!enabled()) return;
      this.dropAtPointer(
        pointer,
        this.dropRadius * (big ? 1.5 : 1),
        big ? 0.14 : 0.01
      );
    };

    this._onMouseMove = (e) => drop(e);
    this._onMouseDown = (e) => drop(e, true);
    this._onTouchMove = (e) => {
      const touches = e.changedTouches;
      for (let i = 0; i < touches.length; i++) drop(touches[i]);
    };

    this.el.addEventListener('mousemove', this._onMouseMove);
    this.el.addEventListener('mousedown', this._onMouseDown);
    this.el.addEventListener('touchmove', this._onTouchMove);
    this.el.addEventListener('touchstart', this._onTouchMove);
  }

  loadImage() {
    gl = this.context;
    const cssBg = getComputedStyle(this.el).backgroundImage;
    const newSource =
      this.imageUrl || extractUrl(this.originalCssBackgroundImage) || extractUrl(cssBg);

    if (newSource === this.imageSource) return;
    this.imageSource = newSource;

    if (!this.imageSource) {
      this.setTransparentTexture();
      return;
    }

    const image = new Image();
    image.onload = () => {
      gl = this.context;
      const isPow2 = (x) => (x & (x - 1)) === 0;
      const wrapping =
        isPow2(image.width) && isPow2(image.height)
          ? gl.REPEAT
          : gl.CLAMP_TO_EDGE;
      gl.bindTexture(gl.TEXTURE_2D, this.backgroundTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapping);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapping);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image
      );
      this.backgroundWidth = image.width;
      this.backgroundHeight = image.height;
      this.hideCssBackground();
    };
    image.onerror = () => {
      gl = this.context;
      this.setTransparentTexture();
    };
    image.crossOrigin = isDataUri(this.imageSource) ? null : this.crossOrigin;
    image.src = this.imageSource;
  }

  step() {
    gl = this.context;
    if (!this.visible) return;
    this.computeTextureBoundaries();
    if (this.running) this.update();
    this.render();
  }

  drawQuad() {
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
  }

  render() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.enable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.renderProgram.id);
    this.bindTexture(this.backgroundTexture, 0);
    this.bindTexture(this.textures[0], 1);
    gl.uniform1f(
      this.renderProgram.locations.perturbance,
      this.perturbance
    );
    gl.uniform2fv(
      this.renderProgram.locations.topLeft,
      this.renderProgram.uniforms.topLeft
    );
    gl.uniform2fv(
      this.renderProgram.locations.bottomRight,
      this.renderProgram.uniforms.bottomRight
    );
    gl.uniform2fv(
      this.renderProgram.locations.containerRatio,
      this.renderProgram.uniforms.containerRatio
    );
    gl.uniform1i(this.renderProgram.locations.samplerBackground, 0);
    gl.uniform1i(this.renderProgram.locations.samplerRipples, 1);
    this.drawQuad();
    gl.disable(gl.BLEND);
  }

  update() {
    gl.viewport(0, 0, this.resolution, this.resolution);
    gl.bindFramebuffer(
      gl.FRAMEBUFFER,
      this.framebuffers[this.bufferWriteIndex]
    );
    this.bindTexture(this.textures[this.bufferReadIndex]);
    gl.useProgram(this.updateProgram.id);
    this.drawQuad();
    this.swapBufferIndices();
  }

  swapBufferIndices() {
    this.bufferWriteIndex = 1 - this.bufferWriteIndex;
    this.bufferReadIndex = 1 - this.bufferReadIndex;
  }

  computeTextureBoundaries() {
    if (!this.backgroundWidth || !this.backgroundHeight) return;
    const cs = getComputedStyle(this.el);
    const backgroundSize = cs.backgroundSize;
    const backgroundAttachment = cs.backgroundAttachment;
    const backgroundPosition = translateBackgroundPosition(
      cs.backgroundPosition
    );

    let container;
    if (backgroundAttachment === 'fixed') {
      container = { left: window.pageXOffset, top: window.pageYOffset };
      container.width = window.innerWidth;
      container.height = window.innerHeight;
    } else {
      container = getOffset(this.el);
    }

    let bgWidth;
    let bgHeight;
    if (backgroundSize === 'cover') {
      const scale = Math.max(
        container.width / this.backgroundWidth,
        container.height / this.backgroundHeight
      );
      bgWidth = this.backgroundWidth * scale;
      bgHeight = this.backgroundHeight * scale;
    } else if (backgroundSize === 'contain') {
      const scale = Math.min(
        container.width / this.backgroundWidth,
        container.height / this.backgroundHeight
      );
      bgWidth = this.backgroundWidth * scale;
      bgHeight = this.backgroundHeight * scale;
    } else {
      const parts = backgroundSize.split(' ');
      bgWidth = parts[0] || '';
      bgHeight = parts[1] || bgWidth;
      if (isPercentage(bgWidth)) {
        bgWidth = (container.width * parseFloat(bgWidth)) / 100;
      } else if (bgWidth !== 'auto') {
        bgWidth = parseFloat(bgWidth);
      }
      if (isPercentage(bgHeight)) {
        bgHeight = (container.height * parseFloat(bgHeight)) / 100;
      } else if (bgHeight !== 'auto') {
        bgHeight = parseFloat(bgHeight);
      }
      if (bgWidth === 'auto' && bgHeight === 'auto') {
        bgWidth = this.backgroundWidth;
        bgHeight = this.backgroundHeight;
      } else {
        if (bgWidth === 'auto') {
          bgWidth =
            this.backgroundWidth * (bgHeight / this.backgroundHeight);
        }
        if (bgHeight === 'auto') {
          bgHeight =
            this.backgroundHeight * (bgWidth / this.backgroundWidth);
        }
      }
    }

    let backgroundX = backgroundPosition[0];
    let backgroundY = backgroundPosition[1];
    if (isPercentage(backgroundX)) {
      backgroundX =
        container.left +
        ((container.width - bgWidth) * parseFloat(backgroundX)) / 100;
    } else {
      backgroundX = container.left + parseFloat(backgroundX);
    }
    if (isPercentage(backgroundY)) {
      backgroundY =
        container.top +
        ((container.height - bgHeight) * parseFloat(backgroundY)) / 100;
    } else {
      backgroundY = container.top + parseFloat(backgroundY);
    }

    const elOffset = getOffset(this.el);
    this.renderProgram.uniforms.topLeft = new Float32Array([
      (elOffset.left - backgroundX) / bgWidth,
      (elOffset.top - backgroundY) / bgHeight,
    ]);
    this.renderProgram.uniforms.bottomRight = new Float32Array([
      this.renderProgram.uniforms.topLeft[0] +
        this.el.clientWidth / bgWidth,
      this.renderProgram.uniforms.topLeft[1] +
        this.el.clientHeight / bgHeight,
    ]);
    const maxSide = Math.max(this.canvas.width, this.canvas.height);
    this.renderProgram.uniforms.containerRatio = new Float32Array([
      this.canvas.width / maxSide,
      this.canvas.height / maxSide,
    ]);
  }

  initShaders() {
    const vertexShader = [
      'attribute vec2 vertex;',
      'varying vec2 coord;',
      'void main() {',
      'coord = vertex * 0.5 + 0.5;',
      'gl_Position = vec4(vertex, 0.0, 1.0);',
      '}',
    ].join('\n');

    this.dropProgram = createProgram(
      vertexShader,
      [
        'precision highp float;',
        'const float PI = 3.141592653589793;',
        'uniform sampler2D texture;',
        'uniform vec2 center;',
        'uniform float radius;',
        'uniform float strength;',
        'varying vec2 coord;',
        'void main() {',
        'vec4 info = texture2D(texture, coord);',
        'float drop = max(0.0, 1.0 - length(center * 0.5 + 0.5 - coord) / radius);',
        'drop = 0.5 - cos(drop * PI) * 0.5;',
        'info.r += drop * strength;',
        'gl_FragColor = info;',
        '}',
      ].join('\n')
    );

    this.updateProgram = createProgram(
      vertexShader,
      [
        'precision highp float;',
        'uniform sampler2D texture;',
        'uniform vec2 delta;',
        'varying vec2 coord;',
        'void main() {',
        'vec4 info = texture2D(texture, coord);',
        'vec2 dx = vec2(delta.x, 0.0);',
        'vec2 dy = vec2(0.0, delta.y);',
        'float average = (',
        'texture2D(texture, coord - dx).r +',
        'texture2D(texture, coord - dy).r +',
        'texture2D(texture, coord + dx).r +',
        'texture2D(texture, coord + dy).r',
        ') * 0.25;',
        'info.g += (average - info.r) * 2.0;',
        'info.g *= 0.995;',
        'info.r += info.g;',
        'gl_FragColor = info;',
        '}',
      ].join('\n')
    );
    gl.uniform2fv(this.updateProgram.locations.delta, this.textureDelta);

    this.renderProgram = createProgram(
      [
        'precision highp float;',
        'attribute vec2 vertex;',
        'uniform vec2 topLeft;',
        'uniform vec2 bottomRight;',
        'uniform vec2 containerRatio;',
        'varying vec2 ripplesCoord;',
        'varying vec2 backgroundCoord;',
        'void main() {',
        'backgroundCoord = mix(topLeft, bottomRight, vertex * 0.5 + 0.5);',
        'backgroundCoord.y = 1.0 - backgroundCoord.y;',
        'ripplesCoord = vec2(vertex.x, -vertex.y) * containerRatio * 0.5 + 0.5;',
        'gl_Position = vec4(vertex.x, -vertex.y, 0.0, 1.0);',
        '}',
      ].join('\n'),
      [
        'precision highp float;',
        'uniform sampler2D samplerBackground;',
        'uniform sampler2D samplerRipples;',
        'uniform vec2 delta;',
        'uniform float perturbance;',
        'varying vec2 ripplesCoord;',
        'varying vec2 backgroundCoord;',
        'void main() {',
        'float height = texture2D(samplerRipples, ripplesCoord).r;',
        'float heightX = texture2D(samplerRipples, vec2(ripplesCoord.x + delta.x, ripplesCoord.y)).r;',
        'float heightY = texture2D(samplerRipples, vec2(ripplesCoord.x, ripplesCoord.y + delta.y)).r;',
        'vec3 dx = vec3(delta.x, heightX - height, 0.0);',
        'vec3 dy = vec3(0.0, heightY - height, delta.y);',
        'vec2 offset = -normalize(cross(dy, dx)).xz;',
        'float specular = pow(max(0.0, dot(offset, normalize(vec2(-0.6, 1.0)))), 4.0);',
        'gl_FragColor = texture2D(samplerBackground, backgroundCoord + offset * perturbance) + specular;',
        '}',
      ].join('\n')
    );
    gl.uniform2fv(this.renderProgram.locations.delta, this.textureDelta);

    this.renderProgram.uniforms.topLeft = new Float32Array([0, 0]);
    this.renderProgram.uniforms.bottomRight = new Float32Array([1, 1]);
    this.renderProgram.uniforms.containerRatio = new Float32Array([1, 1]);
  }

  initTexture() {
    this.backgroundTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.backgroundTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }

  setTransparentTexture() {
    gl.bindTexture(gl.TEXTURE_2D, this.backgroundTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      WaterRipples._transparentPixels
    );
  }

  hideCssBackground() {
    const inlineCss = this.el.style.backgroundImage;
    if (inlineCss === 'none') return;
    this.originalInlineCss = inlineCss;
    this.originalCssBackgroundImage = getComputedStyle(this.el).backgroundImage;
    this.el.style.backgroundImage = 'none';
  }

  restoreCssBackground() {
    this.el.style.backgroundImage = this.originalInlineCss || '';
  }

  dropAtPointer(pointer, radius, strength) {
    const cs = getComputedStyle(this.el);
    const borderLeft = parseInt(cs.borderLeftWidth, 10) || 0;
    const borderTop = parseInt(cs.borderTopWidth, 10) || 0;
    const offset = getOffset(this.el);
    this.drop(
      pointer.pageX - offset.left - borderLeft,
      pointer.pageY - offset.top - borderTop,
      radius,
      strength
    );
  }

  drop(x, y, radius, strength) {
    gl = this.context;
    const elWidth = this.el.clientWidth;
    const elHeight = this.el.clientHeight;
    const longestSide = Math.max(elWidth, elHeight);
    const r = radius / longestSide;
    const pos = new Float32Array([
      (2 * x - elWidth) / longestSide,
      (elHeight - 2 * y) / longestSide,
    ]);
    gl.viewport(0, 0, this.resolution, this.resolution);
    gl.bindFramebuffer(
      gl.FRAMEBUFFER,
      this.framebuffers[this.bufferWriteIndex]
    );
    this.bindTexture(this.textures[this.bufferReadIndex]);
    gl.useProgram(this.dropProgram.id);
    gl.uniform2fv(this.dropProgram.locations.center, pos);
    gl.uniform1f(this.dropProgram.locations.radius, r);
    gl.uniform1f(this.dropProgram.locations.strength, strength);
    this.drawQuad();
    this.swapBufferIndices();
  }

  updateSize() {
    const newWidth = this.el.clientWidth;
    const newHeight = this.el.clientHeight;
    if (newWidth !== this.canvas.width || newHeight !== this.canvas.height) {
      this.canvas.width = newWidth;
      this.canvas.height = newHeight;
    }
  }

  destroy() {
    this.el.removeEventListener('mousemove', this._onMouseMove);
    this.el.removeEventListener('mousedown', this._onMouseDown);
    this.el.removeEventListener('touchmove', this._onTouchMove);
    this.el.removeEventListener('touchstart', this._onTouchMove);
    window.removeEventListener('resize', this.updateSize);
    this.el.classList.remove('water-ripples');
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.restoreCssBackground();
    this.destroyed = true;
    gl = null;
  }
}
