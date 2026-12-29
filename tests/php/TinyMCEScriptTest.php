<?php

namespace SilverStripe\TinyMCE\Tests;

use SilverStripe\Control\Controller;
use SilverStripe\Control\Director;
use SilverStripe\Core\Manifest\ModuleLoader;
use SilverStripe\Dev\SapphireTest;
use SilverStripe\Forms\HTMLEditor\HTMLEditorField;
use SilverStripe\TinyMCE\TinyMCEConfig;
use SilverStripe\View\Requirements;
use SilverStripe\View\Requirements_Backend;

class TinyMCEScriptTest extends SapphireTest
{
    protected $usesDatabase = false;

    public function testARenderedFieldRequiresTinyMceAndNothingElse(): void
    {
        $original = Requirements::backend();
        Requirements::set_backend(new Requirements_Backend());
        try {
            $field = (new HTMLEditorField('Body'))->setEditorConfig(new TinyMCEConfig());
            $field->Field();
            $backend = Requirements::backend();
            $this->assertSame(
                [
                    ModuleLoader::getModule('silverstripe/htmleditor-tinymce')
                        ->getResource('client/dist/tinymce/tinymce.min.js')
                        ->getURL(),
                ],
                array_keys($backend->getJavascript())
            );
            $this->assertSame([], $backend->getCSS());
            $this->assertSame([], $backend->getCustomScripts());
            $this->assertSame([], $backend->getCustomHeadTags());
        } finally {
            Requirements::set_backend($original);
        }
    }

    public function testScriptUrlFollowsABaseDirThatIsAPlainFolder(): void
    {
        TinyMCEConfig::config()->set('base_dir', 'my/tinymce');
        $this->assertSame(
            Controller::join_links(Director::baseURL(), 'my/tinymce', 'tinymce.min.js'),
            (new TinyMCEConfig())->getScriptURL()
        );
    }
}
