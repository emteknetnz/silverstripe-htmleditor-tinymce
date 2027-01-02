<?php

namespace SilverStripe\TinyMCE\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use SilverStripe\Admin\ComponentRegistry;
use SilverStripe\Core\Manifest\ModuleLoader;
use SilverStripe\Core\Manifest\ModuleManifest;
use SilverStripe\Dev\SapphireTest;
use SilverStripe\TinyMCE\TinyMCEConfig;

class TinyMCEFileLinkMenuTest extends SapphireTest
{
    private const FILE_FACTORY = 'SilverStripe\AssetAdmin\Forms\FileLinkFormFactory';

    protected $usesDatabase = true;

    public static function provideFileItemIsTheLastForTheCodeOfTheFilesSection(): array
    {
        return [
            'an administrator' => [
                'permission' => 'ADMIN',
                'hasItem' => true,
            ],
            'the code of the Files section' => [
                'permission' => 'CMS_ACCESS_AssetAdmin',
                'hasItem' => true,
            ],
            'the code of the Pages section' => [
                'permission' => 'CMS_ACCESS_CMSMain',
                'hasItem' => false,
            ],
            'nobody logged in' => [
                'permission' => null,
                'hasItem' => false,
            ],
        ];
    }

    #[DataProvider('provideFileItemIsTheLastForTheCodeOfTheFilesSection')]
    public function testFileItemIsTheLastForTheCodeOfTheFilesSection(?string $permission, bool $hasItem): void
    {
        if ($permission === null) {
            $this->logOut();
        } else {
            $this->logInWithPermission($permission);
        }
        $menu = (new TinyMCEConfig())->getConfigSchemaData()['linkMenu'];
        $names = ['internal', 'external', 'anchor', 'email', 'phone'];
        $this->assertSame($hasItem ? [...$names, 'file'] : $names, array_column($menu, 'name'));
        $this->assertTrue(array_is_list($menu));
        if ($hasItem) {
            $this->assertSame(
                ['name' => 'file', 'title' => 'Link to a file', 'component' => TinyMCEFileLinkMenuTest::FILE_FACTORY],
                $menu[count($menu) - 1]
            );
        }
    }

    public function testThereIsNoFileItemWithoutAssetAdmin(): void
    {
        $this->logInWithPermission('ADMIN');
        $config = new TinyMCEConfig();
        ModuleLoader::inst()->pushManifest(new ModuleManifest(__DIR__));
        try {
            $menu = $config->getLinkMenu();
        } finally {
            ModuleLoader::inst()->popManifest();
        }
        $this->assertSame(['external', 'email', 'phone'], array_column($menu, 'name'));
    }

    public function testTheRegistryHasAComponentForTheClassOfTheFileItem(): void
    {
        $urls = ComponentRegistry::create(false)->getComponentUrls();
        $this->assertArrayHasKey(TinyMCEFileLinkMenuTest::FILE_FACTORY, $urls);
        $this->assertStringContainsString(
            'silverstripe/asset-admin/client/dist/esm/dialogs/FileLinkDialog.js',
            $urls[TinyMCEFileLinkMenuTest::FILE_FACTORY]
        );
    }
}
