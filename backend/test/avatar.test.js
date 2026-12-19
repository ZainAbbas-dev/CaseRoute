const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validAvatar } = require('../services/avatar');
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1sAAAAASUVORK5CYII=';
test('account photos accept bounded raster data and reject external, active or mismatched content',()=>{
 assert.equal(validAvatar(png),true);
 for(const value of ['https://example.test/photo.png','data:image/svg+xml;base64,PHN2Zy8+','data:image/png;base64,YWJjZA==',png.replace('png','jpeg'),'data:image/png;base64,'+'A'.repeat(1400004),{},null]) assert.equal(validAvatar(value),false);
});
