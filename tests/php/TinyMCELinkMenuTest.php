<?php

namespace SilverStripe\TinyMCE\Tests;

use SilverStripe\Core\Manifest\ModuleLoader;
use SilverStripe\Core\Manifest\ModuleManifest;
use SilverStripe\Dev\SapphireTest;
use SilverStripe\TinyMCE\TinyMCEConfig;

class TinyMCELinkMenuTest extends SapphireTest
{
    protected $usesDatabase = false;

    public function testLinkMenuWithoutCmsHasNoInternalAndNoAnchorItem(): void
    {
        $config = new TinyMCEConfig();
        ModuleLoader::inst()->pushManifest(new ModuleManifest(__DIR__));
        try {
            $menu = $config->getLinkMenu();
        } finally {
            ModuleLoader::inst()->popManifest();
        }
        $this->assertSame(['external', 'email', 'phone'], array_column($menu, 'name'));
        $this->assertTrue(array_is_list($menu));
    }
}
