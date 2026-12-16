import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let keys;

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yq-keys-test-'));
  process.env.YQ_DATA_DIR = dir;
  delete process.env.ADMIN_KEY;
  keys = await import('./keys.mjs');
});

afterAll(() => {
  delete process.env.YQ_DATA_DIR;
});

describe('权限秘钥存储', () => {
  it('默认管理员秘钥为 yuzhaozheng，大小写不敏感', () => {
    expect(keys.getAdminKey()).toBe('yuzhaozheng');
    // 注意：vite.config.ts 会在测试启动时先加载一次模块，可能已写入过默认数据；
    // 这里以配置值不区分大小写校验为准
    const who = keys.verifyKey('yuzhaozheng');
    expect(who).toMatchObject({ role: 'admin', scopes: ['admin'] });
    expect(keys.verifyKey('YUZHAOZHENG').role).toBe('admin');
  });

  it('无效或空秘钥给出明确错误', () => {
    expect(() => keys.verifyKey('')).toThrowError(/请输入/);
    expect(() => keys.verifyKey('YQ-AAAA-BBBB-CCCC')).toThrowError(/秘钥无效/);
  });

  it('创建后按权限范围校验，并记录使用次数', () => {
    const rec = keys.createKey({ name: '小王', scopes: ['pindou'] });
    expect(rec.key).toMatch(/^YQ-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(rec.status).toBe('active');
    expect(rec.scopes).toEqual(['pindou']);

    const who = keys.verifyKey(rec.key);
    expect(who).toMatchObject({ role: 'user', scopes: ['pindou'], name: '小王' });

    const listed = keys.listKeys().find((k) => k.id === rec.id);
    expect(listed.useCount).toBe(1);
    expect(listed.lastUsedAt).toBeGreaterThan(0);
  });

  it('至少需要一项权限，重复权限自动去重', () => {
    expect(() => keys.createKey({ name: '空权限', scopes: [] })).toThrowError(/至少选择/);
    expect(() => keys.createKey({ name: '乱填', scopes: ['nope'] })).toThrowError(/至少选择/);
    const rec = keys.createKey({ name: '双修', scopes: ['pindou', 'crochet', 'pindou'] });
    expect(rec.scopes).toEqual(['pindou', 'crochet']);
  });

  it('停用后拒绝，启用后恢复', () => {
    const rec = keys.createKey({ name: '临时', scopes: ['crochet'] });
    keys.updateKey(rec.id, { disabled: true });
    expect(() => keys.verifyKey(rec.key)).toThrowError(/停用/);
    keys.updateKey(rec.id, { disabled: false });
    expect(keys.verifyKey(rec.key).scopes).toEqual(['crochet']);
  });

  it('过期的秘钥被拒绝，过期的有效期不允许设置', async () => {
    const rec = keys.createKey({ name: '快过期', scopes: ['pindou'], expiresAt: Date.now() + 5 });
    await new Promise((r) => setTimeout(r, 20));
    expect(() => keys.verifyKey(rec.key)).toThrowError(/过期/);
    expect(keys.listKeys().find((k) => k.id === rec.id).status).toBe('expired');
    expect(() => keys.updateKey(rec.id, { expiresAt: Date.now() - 1000 })).toThrowError(/晚于当前时间/);
  });

  it('重新生成会作废旧秘钥', () => {
    const rec = keys.createKey({ name: '重置', scopes: ['pindou'] });
    const next = keys.regenerateKey(rec.id);
    expect(next.key).not.toBe(rec.key);
    expect(() => keys.verifyKey(rec.key)).toThrowError(/秘钥无效/);
    expect(keys.verifyKey(next.key).role).toBe('user');
  });


  it('小程序端用户秘钥默认 24 小时权限，到期拒绝；重新生成后重新计时', () => {
    const T = 1_800_000_000_000;
    const rec = keys.createKey({ name: '小程序用户', scopes: ['pindou', 'crochet'] });
    // Web 端校验不带 mp 标记，不受 24 小时限制
    expect(keys.verifyKey(rec.key, { now: T }).role).toBe('user');
    expect(keys.verifyKey(rec.key, { now: T }).mpExpiresAt).toBeUndefined();
    // 小程序首次使用开始计 24 小时
    const first = keys.verifyKey(rec.key, { mp: true, now: T });
    expect(first.mpExpiresAt).toBe(T + keys.MP_ACCESS_MS);
    expect(first.scopes).toEqual(['pindou', 'crochet']);
    // 有效期内再次校验返回相同的到期时间
    expect(keys.verifyKey(rec.key, { mp: true, now: T + 1000 }).mpExpiresAt).toBe(T + keys.MP_ACCESS_MS);
    expect(keys.verifyKey(rec.key, { mp: true, now: T + keys.MP_ACCESS_MS - 1 }).mpExpiresAt).toBe(T + keys.MP_ACCESS_MS);
    // 到期后被拒绝，错误码 MP_EXPIRED
    let caught = null;
    try {
      keys.verifyKey(rec.key, { mp: true, now: T + keys.MP_ACCESS_MS });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeTruthy();
    expect(caught.code).toBe('MP_EXPIRED');
    expect(caught.message).toMatch(/24 小时/);
    // 存档同步等后台请求同样受小程序 24 小时限制
    expect(() => keys.verifyKey(rec.key, { mp: true, track: false, now: T + keys.MP_ACCESS_MS + 5 })).toThrowError(/到期/);
    // Web 端仍可正常进入
    expect(keys.verifyKey(rec.key, { now: T + keys.MP_ACCESS_MS + 5000 }).role).toBe('user');
    // 管理员秘钥不受小程序 24 小时限制
    const admin = keys.verifyKey('yuzhaozheng', { mp: true, now: T + 99 * keys.MP_ACCESS_MS });
    expect(admin.role).toBe('admin');
    expect(admin.mpExpiresAt).toBeUndefined();
    // 重新生成秘钥会重置小程序 24 小时计时
    const next = keys.regenerateKey(rec.id);
    const renewedAt = T + keys.MP_ACCESS_MS + 10000;
    expect(keys.verifyKey(next.key, { mp: true, now: renewedAt }).mpExpiresAt).toBe(renewedAt + keys.MP_ACCESS_MS);
  });
  it('删除后秘钥失效且列表不再包含', () => {
    const rec = keys.createKey({ name: '待删', scopes: ['pindou'] });
    keys.deleteKey(rec.id);
    expect(() => keys.verifyKey(rec.key)).toThrowError(/秘钥无效/);
    expect(keys.listKeys().some((k) => k.id === rec.id)).toBe(false);
    expect(() => keys.deleteKey(rec.id)).toThrowError(/不存在/);
  });

  it('工作台存档按秘钥归属隔离，互不可见', () => {
    const a = keys.createKey({ name: '存档 A', scopes: ['pindou'] });
    const b = keys.createKey({ name: '存档 B', scopes: ['pindou'] });
    expect(keys.getArchive(a.id, 'douge.pindou.autosave.v1')).toBeNull();
    keys.putArchive(a.id, 'douge.pindou.autosave.v1', { doc: 'A的作品', savedAt: 1 });
    expect(keys.getArchive(a.id, 'douge.pindou.autosave.v1').data).toEqual({ doc: 'A的作品', savedAt: 1 });
    expect(keys.getArchive(b.id, 'douge.pindou.autosave.v1')).toBeNull();
    expect(keys.getArchive('admin', 'douge.pindou.autosave.v1')).toBeNull();
    // 同 owner 覆盖更新
    keys.putArchive(a.id, 'douge.pindou.autosave.v1', { doc: 'A的新作品', savedAt: 2 });
    expect(keys.getArchive(a.id, 'douge.pindou.autosave.v1').data).toEqual({ doc: 'A的新作品', savedAt: 2 });
    // 不同命名空间（拼豆 / 钩织）互不覆盖
    keys.putArchive(a.id, 'yuzaki-crochet-v1', { doc: 'A的钩织' });
    expect(keys.getArchive(a.id, 'douge.pindou.autosave.v1').data.doc).toBe('A的新作品');
  });

  it('存档同步请求（track=false）不增加秘钥使用次数', () => {
    const rec = keys.createKey({ name: '同步计数', scopes: ['pindou'] });
    const who = keys.verifyKey(rec.key, { track: false });
    expect(who.keyId).toBe(rec.id);
    expect(keys.listKeys().find((k) => k.id === rec.id).useCount).toBe(0);
  });
});
