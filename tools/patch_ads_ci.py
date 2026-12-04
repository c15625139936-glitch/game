import pathlib, sys
root = pathlib.Path.cwd()
E = []
P = "cocos/assets/Scripts/Platform.ts"

E.append((P, "    private static _rewarded: AnyObj = null;",
"""    /** 当前平台广告位；还是占位值就当没有，直接跳过，避免真机「无填充」报错 */
    private static adUnitId(): string {
        const id = this.platform() === 'douyin' ? AD_UNIT.douyin : AD_UNIT.wechat;
        if (!id || /x{6,}/i.test(id)) {
            console.warn('[ad] adUnitId 仍是占位值：' + id);
            return '';
        }
        return id;
    }

    private static _rewarded: AnyObj = null;""", "8 新增 adUnitId 守卫"))

E.append((P,
"""        const unitId = this.platform() === 'douyin' ? AD_UNIT.douyin : AD_UNIT.wechat;
        if (!this._rewarded) {""",
"""        const unitId = this.adUnitId();
        if (!unitId) { onResult(false); return; }
        if (!this._rewarded) {""", "9 激励视频走守卫"))

E.append((P,
"""        if (!this._banner) {
            const info = api.getSystemInfoSync();
            const w = Math.max(info.windowWidth * 0.7, 300);
            this._banner = api.createBannerAd({
                adUnitId: AD_UNIT.wechat,""",
"""        const unitId = this.adUnitId();
        if (!unitId) return;
        if (!this._banner) {
            const info = api.getSystemInfoSync();
            const w = Math.max(info.windowWidth * 0.7, 300);
            this._banner = api.createBannerAd({
                adUnitId: unitId,""", "10 横幅修掉硬编码"))

P = ".github/workflows/check.yml"
E.append((P, "      - name: 生成物漂移检查（提交的产物必须能由脚本重现）",
"""      - name: 类型检查（tsc --noEmit）
        run: |
          npx --yes -p typescript@5.4 tsc --noEmit \\
            --target es2017 --lib es2019,dom --module esnext \\
            --moduleResolution bundler --experimentalDecorators \\
            --skipLibCheck --strict false \\
            tools/typecheck/cc.d.ts cocos/assets/Scripts/*.ts

      - name: 生成物漂移检查（提交的产物必须能由脚本重现）""", "11 CI 加 tsc"))

miss = []
for p, old, new, label in E:
    f = root / p
    if not f.exists():
        miss.append("文件不存在 " + p); continue
    if old not in f.read_text(encoding="utf-8"):
        miss.append("锚点未命中：" + label)
if miss:
    print("\n".join(miss)); print("未修改任何文件"); sys.exit(1)
for p, old, new, label in E:
    f = root / p
    f.write_text(f.read_text(encoding="utf-8").replace(old, new, 1), encoding="utf-8")
    print("ok  " + label)
print("\n4 处已写入")
